// User-launched, foreground test watcher. No listening port or command queue.
import fs from "node:fs";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
function fingerprint() {
  const h = createHash("sha256");
  for (const dir of ["src", "tests", "data/curated"]) {
    for (const file of fs.readdirSync(dir, { recursive: true }).sort()) {
      const p = dir + "/" + file;
      if (/\.(tsx?|mjs|css|json|glsl)$/.test(p) && fs.statSync(p).isFile())
        h.update(p).update(fs.readFileSync(p));
    }
  }
  for (const p of [
    "index.html",
    "playwright.config.ts",
    "vite.config.ts",
    "package.json",
  ])
    h.update(fs.readFileSync(p));
  return h.digest("hex");
}
if (process.argv.includes("--check")) {
  console.log("Watch fingerprint", fingerprint());
  process.exit(0);
}
const log = "reports/browser-watch.log",
  status = "reports/browser-watch.json";
fs.mkdirSync("reports", { recursive: true });
let running = false,
  previous = "",
  pending = fingerprint(),
  since = 0,
  child;
function write(state, hash, code) {
  fs.writeFileSync(
    status + ".tmp",
    JSON.stringify(
      { state, hash, code, utc: new Date().toISOString() },
      null,
      2,
    ),
  );
  fs.renameSync(status + ".tmp", status);
}
function check() {
  let hash;
  try {
    hash = fingerprint();
  } catch {
    return;
  }
  if (hash !== pending) {
    pending = hash;
    since = Date.now();
    return;
  }
  if (running || hash === previous || Date.now() - since < 3500) return;
  running = true;
  previous = hash;
  write("running", hash);
  console.log("Running browser suite…");
  const output = fs.createWriteStream(log);
  child = spawn(
    process.execPath,
    [
      "node_modules/@playwright/test/cli.js",
      "test",
      "tests/browser.spec.ts",
      "--reporter=list",
    ],
    {
      env: {
        ...process.env,
        PLAYWRIGHT_BROWSERS_PATH: process.cwd() + "/.browsers",
        BENCH: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (chunk) => {
      output.write(chunk);
      process.stdout.write(chunk);
    });
  child.once("close", (code) => {
    output.end();
    running = false;
    child = null;
    write(code === 0 ? "passed" : "failed", hash, code);
    console.log("Watching for edits. Press Control-C to stop.");
  });
}
process.once("SIGINT", () => {
  clearInterval(timer);
  child?.kill("SIGINT");
  if (!running) write("stopped", previous);
});
const timer = setInterval(check, 1500);
check();
