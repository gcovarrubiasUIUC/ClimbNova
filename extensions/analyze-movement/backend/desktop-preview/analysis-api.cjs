const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { createWriteStream, existsSync } = require("node:fs");
const { mkdtemp, readFile, rm, writeFile } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const videoTypes = new Set([".mov", ".mp4", ".m4v", ".webm", ".avi", ".mkv"]);
const photoTypes = new Set([".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp"]);
const maxVideo = 150 * 1024 * 1024;
const maxPhoto = 16 * 1024 * 1024;
const referenceLife = 8 * 60 * 60 * 1000;

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, body) {
  if (res.destroyed || res.headersSent) return;
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function parsePoints(text, finishIndex) {
  let points;
  try { points = JSON.parse(text || ""); } catch {}
  const valid = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite) &&
    p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1 && p[2] >= 0.01 && p[2] <= 0.1;
  if (!Array.isArray(points) || points.length < 2 || points.length > 36 || !points.every(valid)) {
    throw new RequestError(400, "Confirm at least two handholds on the wall photo before uploading your climb.");
  }
  if (new Set(points.map(([x, y]) => `${x},${y}`)).size !== points.length) {
    throw new RequestError(400, "Remove any duplicate handhold points before analyzing.");
  }
  if (finishIndex !== null && (!/^\d+$/.test(finishIndex) || Number(finishIndex) >= points.length)) {
    throw new RequestError(400, "Choose a finish hold from the confirmed route.");
  }
  return {
    holds: Object.fromEntries(points.map(([x, y, radius], i) => [`H${i + 1}`, { center: [x, y], radius }])),
    finishHoldId: finishIndex === null ? undefined : `H${Number(finishIndex) + 1}`,
  };
}

async function storeUpload(req, res, file, max, note) {
  let bytes = 0;
  const limit = new Transform({
    transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      if (bytes > max) {
        send(res, 413, { error: note });
        callback(new RequestError(413, note));
      } else callback(null, chunk);
    },
  });
  await pipeline(req, limit, createWriteStream(file, { flags: "wx" }));
  if (!bytes) throw new RequestError(400, "The selected file is empty.");
}

async function runAnalyzer(python, args, res, temp, timeout, env = {}) {
  if (res.destroyed) throw new Error("The browser closed the request.");
  const child = spawn(python, args, {
    env: { ...process.env, ...env, MPLCONFIGDIR: path.join(temp, "matplotlib"), PYTHONUTF8: "1" },
    windowsHide: true, stdio: ["ignore", "ignore", "pipe"],
  });
  let timedOut = false;
  let stderr = "";
  const stop = () => { if (!child.killed) child.kill(); };
  const timer = setTimeout(() => { timedOut = true; stop(); }, timeout);
  res.once("close", stop);
  child.stderr.on("data", chunk => { stderr = (stderr + chunk.toString()).slice(-8000); });
  let code;
  try {
    code = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", resolve);
    });
  } finally {
    clearTimeout(timer);
    res.off("close", stop);
  }
  if (timedOut) throw new RequestError(504, "Processing took too long. Try a smaller file or a shorter video.");
  if (code !== 0 && !res.destroyed) {
    const inputError = stderr.match(/^INPUT_ERROR: (.+)$/m)?.[1]?.trim();
    if (inputError) throw new RequestError(422, inputError);
    console.error("ClimbNova analyzer exited with code", code);
    throw new RequestError(500, "The local analyzer could not finish this file.");
  }
}

function createAnalysisApi({ python, modelRoot, analyzerRoot = modelRoot, host, origin, token }) {
  if (host !== "127.0.0.1" && !token) {
    throw new Error("Set CLIMBNOVA_ANALYSIS_TOKEN before enabling a non-loopback analysis server.");
  }
  const paths = {
    analyze: path.join(analyzerRoot, "analyze_video.py"),
    climbsight: path.join(analyzerRoot, "analyze_climbsight.py"),
    climbsightEngine: path.join(modelRoot, "vendor", "climbsight"),
    climbsightLibraries: path.join(modelRoot, ".local", "climbsight-libs"),
    prepare: path.join(analyzerRoot, "prepare_reference.py"),
    route: path.join(modelRoot, "trial_04_denny.json"),
    photo: path.join(modelRoot, "runs", "review_04", "reference.jpg"),
    pose: path.join(modelRoot, ".local", "pose_landmarker_full.task"),
    matcher: path.join(modelRoot, "runs", "hold_matcher.json"),
  };
  const references = new Map();
  let activeVideo = false;
  let activePhoto = false;
  function purgeReferences() {
    for (const [id, ref] of references) {
      if (ref.expires <= Date.now()) references.delete(id);
    }
  }

  return async function handle(req, res, url) {
    if (req.headers.origin) {
      const allowed = req.headers.origin === `http://${req.headers.host}` || req.headers.origin === origin;
      if (!allowed) return send(res, 403, { error: "This browser origin is not allowed to submit local files." });
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
      }).end();
      return;
    }
    if (req.method !== "POST") return send(res, 405, { error: "Use POST to submit a file." });
    if (token && req.headers.authorization !== `Bearer ${token}`) {
      return send(res, 401, { error: "The analysis server requires its access token." });
    }
    if (req.headers["content-type"] !== "application/octet-stream") {
      return send(res, 415, { error: "Submit the original file." });
    }
    const isReference = url.pathname === "/api/hand-holds/reference";
    const isClimbSight = url.pathname === "/api/climbsight";
    const heightCm = isClimbSight ? url.searchParams.get("heightCm") : null;
    if (heightCm !== null && (!/^\d+(?:\.\d+)?$/.test(heightCm) || Number(heightCm) < 80 || Number(heightCm) > 250)) {
      return send(res, 400, { error: "Enter a height between 80 and 250 cm." });
    }
    const fromVideo = isReference && url.searchParams.get("from") === "video";
    const isPhoto = isReference && !fromVideo;
    const supported = isPhoto ? photoTypes : videoTypes;
    const limit = isPhoto ? maxPhoto : maxVideo;
    const sizeError = isPhoto ? "Choose a wall photo smaller than 16 MB." : "Choose a video smaller than 150 MB.";
    const name = path.win32.basename(url.searchParams.get("name") || "");
    const ext = path.extname(name).toLowerCase();
    if (name.length > 150 || /[\x00-\x1f]/.test(name) || !supported.has(ext)) {
      return send(res, 400, { error: isPhoto ? "Choose a JPEG, PNG, WebP, or HEIC photo." : "Choose a MOV, MP4, M4V, WebM, AVI, or MKV video." });
    }
    if (Number(req.headers["content-length"]) > limit) return send(res, 413, { error: sizeError });
    if (isReference ? activePhoto : activeVideo) {
      return send(res, 503, { error: isReference ? "A wall reference is already being prepared." : "One clip is already being analyzed. Try again when it finishes." });
    }

    purgeReferences();
    let customReference;
    let customRoute;
    let temp;
    let locked = false;
    try {
      if (!isReference && !isClimbSight && url.searchParams.get("route") === "custom") {
        customReference = references.get(url.searchParams.get("reference"));
        if (!customReference) throw new RequestError(404, "This wall photo is no longer available. Choose it again to restore the route.");
        customRoute = parsePoints(url.searchParams.get("holds"), url.searchParams.get("finishIndex"));
      } else if (!isReference && !isClimbSight && url.searchParams.get("route") !== "route-04") {
        throw new RequestError(400, "Choose and confirm a wall reference before analyzing your clip.");
      }
      const required = isClimbSight
        ? [paths.climbsight, paths.climbsightEngine, paths.pose]
        : isReference ? [paths.prepare] : [paths.analyze, paths.pose, paths.matcher, ...(customReference ? [] : [paths.route, paths.photo])];
      if (![python, ...required].every(existsSync)) {
        throw new RequestError(503, "The local analyzer is not set up. Start ClimbNova with the updated desktop launcher.");
      }
      if (isReference) activePhoto = true;
      else activeVideo = true;
      locked = true;
      temp = await mkdtemp(path.join(os.tmpdir(), "climbnova-upload-"));
      const input = path.join(temp, "input" + ext);
      const output = path.join(temp, "result.json");
      await storeUpload(req, res, input, limit, sizeError);
      if (res.destroyed) return;

      if (isReference) {
        const photo = path.join(temp, "wall.jpg");
        await runAnalyzer(python, [paths.prepare, "--source", input, "--photo", photo, "--result", output, ...(fromVideo ? ["--from-video"] : [])], res, temp, 45000);
        if (res.destroyed) return;
        const image = await readFile(photo);
        const data = JSON.parse(await readFile(output, "utf8"));
        const id = randomUUID();
        if (references.size >= 16) references.delete(references.keys().next().value);
        references.set(id, { image, expires: Date.now() + referenceLife });
        return send(res, 200, { id, ...data, preview: `data:image/jpeg;base64,${image.toString("base64")}` });
      }

      if (isClimbSight) {
        await runAnalyzer(python, [
          paths.climbsight, "--video", input, `--name=${name}`, "--model", paths.pose,
          "--engine", paths.climbsightEngine, "--output", output,
          ...(url.searchParams.get("multiPerson") === "1" ? ["--multi-person"] : []),
          ...(heightCm === null ? [] : ["--height-cm", heightCm]),
        ], res, temp, 600000, {
          PYTHONPATH: [existsSync(paths.climbsightLibraries) ? paths.climbsightLibraries : null, process.env.PYTHONPATH].filter(Boolean).join(path.delimiter),
          PYTHONDONTWRITEBYTECODE: "1",
        });
        if (res.destroyed) return;
        return send(res, 200, JSON.parse(await readFile(output, "utf8")));
      }

      let route = paths.route;
      let photo = paths.photo;
      if (customReference) {
        route = path.join(temp, "custom-route.json");
        photo = path.join(temp, "wall.jpg");
        await writeFile(route, JSON.stringify({ trial: "custom_route", video: name, holds: customRoute.holds, contacts: [] }));
        await writeFile(photo, customReference.image);
      }
      await runAnalyzer(python, [
        paths.analyze, "--video", input, `--name=${name}`, "--route", route,
        "--photo", photo, "--pose-model", paths.pose, "--model", paths.matcher,
        "--output", output,
      ], res, temp, 600000);
      if (res.destroyed) return;
      const report = JSON.parse(await readFile(output, "utf8"));
      if (customRoute?.finishHoldId) report.finishHoldId = customRoute.finishHoldId;
      send(res, 200, report);
    } catch (error) {
      if (error instanceof RequestError) send(res, error.status, { error: error.message });
      else if (!res.destroyed) {
        console.error("ClimbNova request failed:", error.code ?? error.name);
        send(res, 500, { error: "Could not process the selected file." });
      }
    } finally {
      try {
        if (temp) await rm(temp, { recursive: true, force: true });
      } catch (error) {
        console.error("ClimbNova temporary upload cleanup failed:", error.code);
      } finally {
        if (locked && isReference) activePhoto = false;
        if (locked && !isReference) activeVideo = false;
      }
    }
  };
}

module.exports = { createAnalysisApi };
