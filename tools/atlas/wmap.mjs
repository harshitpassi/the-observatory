import fs from "node:fs";
import { createHash } from "node:crypto";
const url =
  "https://lambda.gsfc.nasa.gov/data/map/dr5/dfp/ilc/wmap_ilc_9yr_v5.fits";
const source = ".originals/wmap.fits",
  file = "public/cache/wmap.bin";
const digest = (b) => createHash("sha256").update(b).digest("hex");
fs.mkdirSync(".originals", { recursive: true });
fs.mkdirSync("public/cache", { recursive: true });
const raw = fs.existsSync(source)
  ? fs.readFileSync(source)
  : Buffer.from(
      await (
        await fetch(url, {
          redirect: "error",
          signal: AbortSignal.timeout(120000),
        })
      ).arrayBuffer(),
    );
if (
  digest(raw) !==
  "4501090f824f9140e916339f9e8e490333f6ffe4257a6ee6a02526c8640099a9"
)
  throw Error("Unexpected WMAP product");
const header = raw.toString("ascii", 0, 5760);
for (const value of [
  "Galactic",
  "NESTED",
  "TEMPERATURE",
  "mK, thermodynamic",
  "3145728",
  "512",
])
  if (!header.includes(value)) throw Error("Unsupported FITS layout");
const n = 12 * 512 ** 2,
  bin = Buffer.alloc(4 * n);
let invalid = 0,
  min = Infinity,
  max = -Infinity;
for (let i = 0; i < n; i++) {
  const temperature = raw.readFloatBE(5760 + i * 8);
  const valid = Number.isFinite(temperature) && temperature > -1e25;
  if (!valid) invalid++;
  else {
    min = Math.min(min, temperature);
    max = Math.max(max, temperature);
  }
  bin.writeFloatLE(valid ? temperature : NaN, 4 * i);
}
if (!fs.existsSync(source)) fs.writeFileSync(source, raw);
const report = {
  url,
  source:
    "NASA LAMBDA · WMAP Science Team · nine-year internal linear combination DR5",
  documentation:
    "https://lambda.gsfc.nasa.gov/product/wmap/dr5/ilc_map_info.html",
  originalSha256: digest(raw),
  derivedSha256: digest(bin),
  pixels: n,
  invalid,
  min,
  max,
  units: "thermodynamic mK",
  projection: "HEALPix NESTED NSIDE 512 Galactic",
  recipe:
    "Read pinned FITS extension 1 column TEMPERATURE. Preserve float32 values in little-endian order. Missing pixels become NaN.",
};
fs.writeFileSync(file + ".tmp", bin);
fs.renameSync(file + ".tmp", file);
fs.writeFileSync("reports/wmap.json", JSON.stringify(report, null, 2));
console.log(report);
