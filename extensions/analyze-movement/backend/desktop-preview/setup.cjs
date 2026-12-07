const { spawnSync } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");

const backend = path.resolve(__dirname, "..");
const generated = existsSync(path.resolve(backend, "../app.json"));
const envDir = path.join(generated ? path.dirname(backend) : backend, ".venv");
const python = path.join(envDir, process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const candidates = process.platform === "win32"
  ? [["py", "-3.12"], ["py", "-3.11"], ["python"]]
  : [["python3.12"], ["python3.11"], ["python3"]];
const probe = "import struct, sys; sys.exit(not (sys.version_info[:2] in [(3,11),(3,12)] and struct.calcsize('P') == 8))";

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync(python)) {
  const runtime = candidates.find(([cmd, ...args]) =>
    spawnSync(cmd, [...args, "-c", probe], { stdio: "ignore" }).status === 0);
  if (!runtime) {
    console.error("Install 64-bit Python 3.12, reopen the terminal, and run setup again.");
    if (process.platform === "win32") console.error("winget install --exact --id Python.Python.3.12");
    process.exit(1);
  }
  const [cmd, ...args] = runtime;
  run(cmd, [...args, "-m", "venv", envDir]);
}
run(python, ["-m", "pip", "install", "-r", path.join(backend, "requirements.txt")]);
run(python, [path.join(__dirname, "install_model.py")]);
console.log("Movement analyzer ready. Run npm run movement:phone.");
