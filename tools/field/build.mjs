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
if (!process.env.FIELD_PYTHON && !process.argv.includes("--verify"))
  run(python, [
    "-m",
    "pip",
    "install",
    "-q",
    "-r",
    "tools/field/requirements.txt",
  ]);
if (process.argv.includes("--lens")) {
  for (const script of ["lens", "uncover_images"])
    run(python, [
      "-B",
      "tools/field/" + script + ".py",
      ...(process.argv.includes("--verify") ? ["--verify"] : []),
    ]);
} else if (
  process.argv.includes("--des") ||
  process.argv.includes("--des-cone")
) {
  if (!process.env.FIELD_PYTHON && !process.argv.includes("--verify"))
    run(python, ["-m", "pip", "install", "-q", "healpy==1.17.3"]);
  run(python, [
    "-B",
    process.argv.includes("--des-cone")
      ? "tools/atlas/des_cone.py"
      : "tools/atlas/des.py",
    ...(process.argv.includes("--verify") ? ["--verify"] : []),
  ]);
} else if (process.argv.includes("--des-space")) {
  run(python, [
    "-B",
    "tools/atlas/des_space.py",
    ...(process.argv.includes("--verify") ? ["--verify"] : []),
  ]);
} else if (process.argv.includes("--tracers")) {
  const verify = process.argv.includes("--verify") ? ["--verify"] : [];
  for (const script of ["tracers", "void_stacks"])
    run(python, ["-B", "tools/atlas/" + script + ".py", ...verify]);
} else if (
  process.argv.includes("--matched") ||
  process.argv.includes("--cluster-maps")
) {
  if (!process.env.FIELD_PYTHON)
    run(python, ["-m", "pip", "install", "-q", "healpy==1.17.3"]);
  run(python, [
    "-B",
    process.argv.includes("--matched")
      ? "tools/atlas/matched.py"
      : "tools/atlas/cluster_maps.py",
  ]);
} else if (process.argv.includes("--planck"))
  run(python, ["-B", "tools/atlas/planck.py"]);
else if (process.argv.includes("--jades")) {
  run(python, ["-B", "tools/field/jades_catalog.py"]);
  run(python, ["-B", "tools/field/nircam.py"]);
  run(python, ["-B", "tools/field/register.py"]);
} else run(python, ["tools/field/prepare.py"]);
