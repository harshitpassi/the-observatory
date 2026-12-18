import http from "node:http";
import fs from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
const host = "127.0.0.1",
  port = 4173;
const origin = "http://" + host + ":" + port;
const types = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".json": "application/json",
  ".tif": "image/tiff",
  ".bin": "application/octet-stream",
};
let syncing;
const server = http.createServer(async (req, res) => {
  const finish = (status, message) => {
    res.writeHead(status, { "Content-Type": "text/plain" });
    res.end(message);
  };
  if (req.headers.host !== host + ":" + port)
    return finish(403, "Local connections only");
  const name = req.url.split("?")[0];
  if (name === "/refresh") {
    if (
      req.method !== "POST" ||
      req.headers.origin !== origin ||
      req.headers["x-observatory"] !== "refresh"
    )
      return finish(403, "Invalid request");
    if (!syncing)
      syncing = new Promise((resolve) => {
        const child = spawn(
          process.execPath,
          [
            "--import",
            "tsx",
            "tools/ingest/index.ts",
            "sync",
            "--target",
            "Jupiter",
            "--target",
            "Europa",
          ],
          { stdio: "inherit" },
        );
        child.once("error", () => resolve(false));
        child.once("exit", (code) => resolve(code === 0));
      }).finally(() => {
        syncing = null;
      });
    const ok = await syncing;
    return finish(
      ok ? 200 : 502,
      ok ? "Checked both catalogs" : "Refresh failed. See source health.",
    );
  }
  if (!["GET", "HEAD"].includes(req.method)) return finish(405, "Read only");
  let file;
  if (name === "/") file = "dist/index.html";
  else if (
    name === "/cache/wmap.bin" ||
    /^\/cache\/planck\/[a-f0-9]{64}\.bin$/.test(name)
  )
    file = "public" + name;
  else if (/^\/assets\/[\w.-]+\.(js|css)$/.test(name)) file = "dist" + name;
  else if (
    /^\/cache\/(?:[a-f0-9]{64}\.(?:png|jpg|json)|(?:maps|frames|health|atlas|quasars|month|spatial|spatial\/[a-f0-9]{64})\.json)$/.test(
      name,
    )
  )
    file = "public" + name;
  else if (/^\/originals\/[a-f0-9]{64}\.tif$/.test(name)) file = "." + name;
  if (!file || !fs.existsSync(file)) return finish(404, "Not cached");
  res.writeHead(200, {
    "Content-Type": types[path.extname(file)],
    "Cache-Control": "no-cache",
    "Content-Length": fs.statSync(file).size,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-ancestors 'none'; object-src 'none'",
  });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file)
    .on("error", () => res.destroy())
    .pipe(res);
});
server.listen(port, host, () => console.log("The Observatory · " + origin));
