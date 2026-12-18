import { spawnSync } from "node:child_process";
import fs from "node:fs";
const python = process.env.FIELD_PYTHON || ".venv-field/bin/python";
function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (!process.env.FIELD_PYTHON && !fs.existsSync(python)) {
  run("python3", ["-m", "venv", ".venv-field"]);
}
if (!process.env.FIELD_PYTHON)
  run(python, [
    "-m",
    "pip",
    "install",
    "-q",
    "-r",
    "tools/field/requirements.txt",
  ]);
run(python, ["tools/field/prepare.py"]);
