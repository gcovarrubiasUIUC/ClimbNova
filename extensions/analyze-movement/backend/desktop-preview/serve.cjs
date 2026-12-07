const { spawn } = require("node:child_process");
const { createReadStream, existsSync, statSync } = require("node:fs");
const { randomBytes } = require("node:crypto");
const { networkInterfaces } = require("node:os");
const { isIPv4 } = require("node:net");
const { createServer } = require("node:http");
const path = require("node:path");
const { createAnalysisApi } = require("./analysis-api.cjs");

const root = path.resolve(process.env.CLIMBNOVA_WEB_DIR || path.join(__dirname, "web"));
const index = path.join(root, "index.html");
const phoneIndex = process.argv.indexOf("--phone");
const phone = phoneIndex !== -1;
function localAddresses() {
  try {
    return [...new Set(Object.values(networkInterfaces()).flat()
      .filter(entry => entry && entry.family === "IPv4" && !entry.internal)
      .map(entry => entry.address))];
  } catch {
    return [];
  }
}
const explicitAddress = process.argv[phoneIndex + 1];
const addresses = phone && !explicitAddress ? localAddresses() : [];
const phoneAddress = explicitAddress || (addresses.length === 1 ? addresses[0] : "");
const host = phone ? phoneAddress : process.env.CLIMBNOVA_HOST || "127.0.0.1";
if (phone && (!isIPv4(host) || host === "0.0.0.0")) {
  console.error("Run ipconfig, find your Wi-Fi IPv4 address, then run npm run movement:phone -- <address>. Available addresses: " + addresses.join(", "));
  process.exit(1);
}
const generated = existsSync(path.resolve(__dirname, "../../app.json"));
const previewRoot = path.resolve(__dirname, generated ? "../.." : "../../../..");
const defaultModelRoot = phone ? path.join(__dirname, "..") : path.join(__dirname, "..", "climbing");
const modelRoot = path.resolve(process.env.CLIMBNOVA_MODEL_DIR || defaultModelRoot);
const venvPython = process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python";
const python = process.env.CLIMBNOVA_PYTHON || (phone ? path.join(generated ? previewRoot : modelRoot, venvPython) : path.join(__dirname, "python", "python.exe"));
if (phone && (!existsSync(python) || !existsSync(path.join(modelRoot, ".local", "pose_landmarker_full.task")))) {
  console.error("Run npm run movement:setup first, then run npm run movement:phone again.");
  process.exit(1);
}
const expoCli = phone ? require.resolve("expo/bin/cli", { paths: [previewRoot] }) : null;
const token = phone ? randomBytes(32).toString("hex") : process.env.CLIMBNOVA_ANALYSIS_TOKEN;
const port = Number(process.env.CLIMBNOVA_PORT || 0);
const analyze = createAnalysisApi({
  python, modelRoot, analyzerRoot: process.env.CLIMBNOVA_ANALYZER_DIR,
  host, origin: process.env.CLIMBNOVA_WEB_ORIGIN, token,
});
const mime = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
};

function resolveAsset(url) {
  const pathname = decodeURIComponent(new URL(url, "http://localhost").pathname);
  const requested = path.resolve(root, "." + pathname);
  if (requested !== root && !requested.startsWith(root + path.sep)) return null;
  try {
    if (statSync(requested).isFile()) return requested;
  } catch (error) {
    if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
  }
  return path.extname(pathname) ? null : index;
}

const server = createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, "http://localhost");
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (url.pathname === "/api/hand-holds" || url.pathname === "/api/hand-holds/reference" || url.pathname === "/api/climbsight") {
    void analyze(req, res, url);
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  try {
    const filename = resolveAsset(req.url);
    if (!filename) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": mime[path.extname(filename)] ?? "application/octet-stream",
      "Content-Length": statSync(filename).size,
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") res.end();
    else createReadStream(filename).on("error", () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(400).end();
  }
});

server.on("error", (error) => {
  console.error("ClimbNova preview could not start:", error.message);
  process.exitCode = 1;
});

server.listen(port, host, async () => {
  const url = `http://${host}:${server.address().port}`;
  if (phone) {
    console.log("Movement analyzer listening at " + url);
    const metro = spawn(process.execPath, [expoCli, "start", "--go", "--lan", "--clear"], {
      cwd: previewRoot, stdio: "inherit",
      env: { ...process.env, REACT_NATIVE_PACKAGER_HOSTNAME: host,
        EXPO_PUBLIC_CLIMBNOVA_ANALYSIS_URL: url, EXPO_PUBLIC_CLIMBNOVA_ANALYSIS_TOKEN: token },
    });
    const shutdown = () => { metro.kill(); server.closeAllConnections(); server.close(); };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
    metro.once("error", error => { console.error(error.message); process.exitCode = 1; shutdown(); });
    metro.once("exit", code => { process.exitCode = code ?? 0; server.closeAllConnections(); server.close(); });
    return;
  }
  if (process.argv.includes("--check")) {
    try {
      const route = await fetch(url + "/analyze");
      const html = await route.text();
      const bundle = html.match(/<script[^>]+src="([^"]+\.js)"/)?.[1];
      if (!route.ok || !bundle) throw new Error("Expected app HTML and script.");
      const script = await fetch(new URL(bundle, url), { method: "HEAD" });
      if (!script.ok) throw new Error("Expected a readable app script.");
      console.log("ClimbNova preview verified:", url);
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    } finally {
      server.close();
    }
    return;
  }
  console.log("ClimbNova is ready at " + url);
  console.log("Keep this window open while using the app. Press Ctrl+C to stop.");
  if (process.argv.includes("--open")) {
    const browser = spawn("explorer.exe", [url], { detached: true, stdio: "ignore" });
    browser.on("error", () => console.log("Open the address above in your browser."));
    browser.unref();
  }
});
