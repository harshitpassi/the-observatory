import fs from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const inputs = JSON.parse(fs.readFileSync("tools/atlas/vast-sources.json"));
const hash = (data, fn = "sha256") => createHash(fn).update(data).digest("hex");
const dir = ".originals/vast/";
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync("public/cache", { recursive: true });
const originals = {};
for (const [name, record] of Object.entries(inputs)) {
  const file = dir + name;
  if (!fs.existsSync(file)) {
    if (process.argv.includes("--verify")) throw Error("Missing " + name);
    execFileSync("curl", [
      "-fsSL",
      "--max-time",
      "120",
      "--retry",
      "3",
      record.url,
      "-o",
      file + ".tmp",
    ]);
    assert.equal(hash(fs.readFileSync(file + ".tmp")), record.sha256);
    fs.renameSync(file + ".tmp", file);
  }
  const bytes = fs.readFileSync(file);
  assert.equal(hash(bytes), record.sha256);
  assert.equal(hash(bytes, "md5"), record.md5);
  originals[name] = bytes;
}
function rows(name, n) {
  const raw = originals[Object.keys(inputs).find((v) => v.includes(name))];
  return raw
    .toString()
    .trim()
    .split(/\r?\n/)
    .filter((v) => !v.startsWith("#"))
    .map((line) => {
      const data = line.trim().split(/\s+/).map(Number);
      assert.ok(data.length === n && data.every(Number.isFinite));
      return data;
    });
}
// Never deserialize the pickle. Extract only fixed arrays from the pinned
// v1.3.1 file after verifying both the publisher MD5 and local SHA-256.
const raw = originals["NSA_main_mask.pickle"];
assert.equal(raw.length, 65031);
assert.equal(raw.readUInt32LE(144), 64800);
const mask = Array.from(raw.subarray(148, 148 + 64800));
assert.ok(mask.every((v) => v === 0 || v === 1));
assert.equal(
  mask.reduce((a, b) => a + b),
  9133,
);
const bounds = [raw.readFloatLE(65016), raw.readFloatLE(65020)];
assert.equal(bounds[0], 0);
assert.ok(Math.abs(bounds[1] - 332.38565) < 1e-4);
const holes = rows("holes", 5);
const vf = rows("maximal", 10).map(([x, y, z, r, id, edge, d, ra, dec, re]) => {
  assert.ok(Math.abs(Math.hypot(x, y, z) - d) < 1e-5);
  assert.equal(mask[Math.floor(ra) * 180 + Math.trunc(dec) + 90], 1);
  return { id, x, y, z, r, edge, d, ra, dec, re, parts: [] };
});
for (const [x, y, z, r, id] of holes) {
  assert.equal(vf[id].id, id);
  assert.ok(r > 0);
  vf[id].parts.push([x, y, z, r]);
}
function voronoi(method) {
  return rows(method, 18).map(
    ([x, y, z, redshift, ra, dec, re, ...params], i) => {
      const area = params[9],
        shared = params[10];
      assert.ok(area > 0 && shared >= 0 && shared <= area);
      return {
        id: i + 1,
        x,
        y,
        z,
        redshift,
        d: Math.hypot(x, y, z),
        ra,
        dec,
        re,
        edge: shared / area > 0.1 ? 1 : 0,
        share: shared / area,
        axes: params.slice(0, 9),
      };
    },
  );
}
const data = {
  VoidFinder: vf,
  VIDE: voronoi("V2_VIDE"),
  REVOLVER: voronoi("V2_REVOLVER"),
  mask: mask.join(""),
  bounds,
};
assert.deepEqual(
  [vf.length, data.VIDE.length, data.REVOLVER.length, holes.length],
  [1163, 531, 518, 39735],
);
assert.ok(
  vf.every(
    (v) =>
      v.parts.length &&
      v.parts.some(
        (p) => p[3] === v.r && p[0] === v.x && p[1] === v.y && p[2] === v.z,
      ),
  ),
);
const json = JSON.stringify(data),
  digest = hash(json),
  file = "public/cache/" + digest + ".json";
const report = {
  catalog: digest,
  release: "Douglass, Veyrat & BenZvi · VAST SDSS DR7 v1.3.1 · Planck 2018",
  url: "https://doi.org/10.5281/zenodo.11043278",
  license: "CC BY 4.0",
  paper: "https://doi.org/10.3847/1538-4365/acabcf",
  holes: holes.length,
  bounds,
  summary: {},
};
for (const method of ["VoidFinder", "VIDE", "REVOLVER"]) {
  const list = data[method],
    values = list.map((v) => v.re).sort((a, b) => a - b);
  report.summary[method] = {
    count: list.length,
    interior: list.filter((v) => !v.edge).length,
    medianEffectiveRadius:
      (values[Math.floor((values.length - 1) / 2)] +
        values[Math.floor(values.length / 2)]) /
      2,
  };
}
if (process.argv.includes("--verify")) {
  assert.equal(hash(fs.readFileSync(file)), digest);
  assert.deepEqual(JSON.parse(fs.readFileSync("reports/vast.json")), report);
} else {
  fs.writeFileSync(file + ".tmp", json);
  fs.renameSync(file + ".tmp", file);
  fs.writeFileSync("reports/vast.json", JSON.stringify(report, null, 2) + "\n");
}
console.log(report);
