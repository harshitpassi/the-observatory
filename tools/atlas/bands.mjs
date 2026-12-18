import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const hashes = JSON.parse(fs.readFileSync("tools/atlas/band-hashes.json"));
const verify = process.argv.includes("--verify");
const root = ".originals/bands/",
  cache = "public/cache/planck/";
const report = "reports/bands.json";
const sum = (b) => createHash("sha256").update(b).digest("hex");
if (!verify)
  for (const p of [root, cache]) fs.mkdirSync(p, { recursive: true });
const sources = {};
function input(file, nside, width, fields) {
  const folder = file.startsWith("wmap_band")
    ? "skymaps/9yr/smoothed"
    : file.startsWith("wmap_mcmc")
      ? "dfp/mcmc_maps"
      : "dfp/mem_maps";
  const url =
    "https://lambda.gsfc.nasa.gov/data/map/dr5/" + folder + "/" + file;
  const path = root + file;
  assert.ok(hashes[file]);
  if (!verify && !fs.existsSync(path)) {
    execFileSync("curl", ["-fsSL", "--retry", "3", "-o", path + ".tmp", url]);
    assert.equal(sum(fs.readFileSync(path + ".tmp")), hashes[file]);
    fs.renameSync(path + ".tmp", path);
  }
  const b = fs.readFileSync(path);
  assert.equal(sum(b), hashes[file]);
  const h = b.toString("ascii", 2880, 5760);
  const value = (key) =>
    h
      .match(/.{80}/g)
      .find((line) => line.slice(0, 8).trim() === key)
      ?.slice(10)
      .split("/")[0]
      .replaceAll("'", "")
      .trim();
  assert.equal(value("ORDERING"), "NESTED");
  assert.equal(Number(value("NSIDE")), nside);
  assert.equal(Number(value("NAXIS1")), width);
  assert.equal(Number(value("NAXIS2")), 12 * nside ** 2);
  for (const [i, key] of fields.entries())
    assert.equal(value("TTYPE" + (i + 1)), key);
  sources[file] = { url, sha256: hashes[file], nside };
  return b;
}
function binary(values) {
  const b = Buffer.from(values.buffer);
  const hash = sum(b),
    p = cache + hash + ".bin";
  if (verify) assert.equal(sum(fs.readFileSync(p)), hash);
  else {
    fs.writeFileSync(p + ".tmp", b);
    fs.renameSync(p + ".tmp", p);
  }
  return hash;
}
function intensity(file, nside, unit) {
  const b = input(file, nside, 8, [
    unit === "GHz" ? "FREQUENCY" : "TEMPERATURE",
    "N_OBS",
  ]);
  assert.ok(b.toString("ascii", 2880, 5760).includes(unit));
  const values = new Float32Array(12 * nside ** 2);
  for (let i = 0; i < values.length; i++) {
    const v = b.readFloatBE(5760 + i * 8);
    assert.ok(Number.isFinite(v) && v > -1e25);
    values[i] = v;
  }
  return binary(values);
}
const components = ["synch", "freefree", "spinning_dust", "thermal_dust"];
const bands = ["K", "Ka", "Q", "V", "W"].map((name, i) => ({
  name,
  ghz: [23, 33, 41, 61, 94][i],
  observed: intensity(
    "wmap_band_smth_imap_r9_9yr_" + name + "_v5.fits",
    512,
    "mK,thermodynamic",
  ),
  foreground: components.map((k) =>
    intensity(
      "wmap_" + name + "_mem_" + k + "_9yr_v5.fits",
      128,
      "mK, antenna",
    ),
  ),
}));
const peak = intensity(
  "wmap_mem_spinning_dust_peak_frequency_9yr_v5.fits",
  128,
  "GHz",
);
const models = ["base", "sdcnm", "fs", "fss"].map((id, j) => {
  const prefix = "wmap_mcmc_" + id + "_";
  const temp = input(prefix + "cmb_temp_9yr_v5.fits", 64, 24, [
    "BESTFIT",
    "MEAN",
    "VARIANCE",
  ]);
  const flags = input(prefix + "flag_9yr_v5.fits", 64, 2, ["FLAG"]);
  const n = 49152;
  const values = new Float32Array(n * 4);
  let rejected = 0,
    badVariance = 0;
  for (let i = 0; i < n; i++) {
    const flag = flags.readInt16BE(5760 + i * 2);
    const [best, mean, variance] = [0, 8, 16].map((k) =>
      temp.readDoubleBE(5760 + i * 24 + k),
    );
    const bad = variance < 0 || ![best, mean, variance].every(Number.isFinite);
    if (bad && !flag) badVariance++;
    const valid = !bad && !flag;
    if (!valid) rejected++;
    values[i] = valid ? mean * 1000 : NaN;
    values[i + n] = valid ? Math.sqrt(variance) * 1000 : NaN;
    values[i + n * 2] = valid ? best * 1000 : NaN;
    values[i + n * 3] = flag;
  }
  return { id, name: "cefg"[j], hash: binary(values), rejected, badVariance };
});
const data = {
  source: "NASA LAMBDA · WMAP DR5 nine-year release",
  ordering: "Galactic NESTED",
  bands,
  components,
  peak,
  models,
  sources,
};
assert.equal(Object.keys(sources).length, 34);
if (verify) assert.deepEqual(JSON.parse(fs.readFileSync(report)), data);
else fs.writeFileSync(report, JSON.stringify(data, null, 2) + "\n");
console.log(
  "WMAP 5 frequency maps, 20 MEM component maps, 1 peak map, 4 MCMC models",
  models.map((m) => [m.name, m.rejected, m.badVariance]),
);
