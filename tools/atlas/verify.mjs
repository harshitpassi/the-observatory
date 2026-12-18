import fs from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const hash = (data) => createHash("sha256").update(data).digest("hex");
const ledger = JSON.parse(fs.readFileSync("reports/atlas.json"));
const atlas = JSON.parse(fs.readFileSync("public/cache/atlas.json"));
for (const id of ["hip", "group", "galaxies", "deep"]) {
  const record = ledger[id],
    { data, ...metadata } = atlas[id];
  assert.deepEqual(metadata, record);
  assert.equal(
    hash(fs.readFileSync(".originals/" + id + ".tsv")),
    record.sourceSha256,
  );
  assert.equal(data.length, record.count);
  assert.equal(hash(JSON.stringify(data)), record.rowsSha256);
  assert.ok(
    data.every(
      ([name, ra, dec, d, m]) =>
        typeof name === "string" &&
        ra >= 0 &&
        ra < 360 &&
        Math.abs(dec) <= 90 &&
        d > 0 &&
        Number.isFinite(m),
    ),
  );
  console.log("Verified", id, data.length);
}

const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const wmap = read("reports/wmap.json"),
  sky = fs.readFileSync("public/cache/wmap.bin");
assert.equal(hash(sky), wmap.derivedSha256);
assert.equal(
  hash(fs.readFileSync(".originals/wmap.fits")),
  wmap.originalSha256,
);
for (const [, , index, temp] of read("tests/wmap-reference.json"))
  assert.equal(sky.readFloatLE(index * 4), temp);
const q = read("reports/quasars.json");
assert.equal(hash(fs.readFileSync("public/cache/quasars.json")), q.sha256);
assert.equal(
  hash(
    fs
      .readFileSync(".originals/dr16q.tsv", "utf8")
      .split(/\r?\n/)
      .filter((s) => /^\d/.test(s))
      .join("\n") + "\n",
  ),
  q.sourceRowsSha256,
);
const spatial = read("public/cache/spatial.json");
function verifyTile(tile) {
  if (tile.children) {
    const rows = tile.children.flatMap(verifyTile);
    assert.equal(rows.length, tile.count);
    return rows;
  }
  assert.match(tile.file, /^[a-f0-9]{64}$/);
  const rows = read("public/cache/spatial/" + tile.file + ".json");
  assert.equal(hash(JSON.stringify(rows)), tile.file);
  assert.equal(rows.length, tile.count);
  return rows;
}
const rows = verifyTile(spatial.index.root);
const canonical = (xs) => xs.map((r) => JSON.stringify(r)).sort();
assert.deepEqual(canonical(rows), canonical(atlas.galaxies.data));
assert.deepEqual(
  spatial.galaxies.data,
  rows.filter((_, i) => i % 16 === 0),
);
for (const key of ["hip", "group", "deep"])
  assert.deepEqual(spatial[key], atlas[key]);
const month = read("public/cache/month.json");
for (const item of read("reports/month.json")) {
  assert.equal(
    hash(fs.readFileSync(".originals/horizons/" + hash(item.url))),
    item.sha256,
  );
  const trajectory = month.records[item.id];
  assert.equal(trajectory.step, item.step);
  assert.equal(trajectory.rows.length, item.heldOut + 1);
  assert.equal(item.step * item.heldOut, month.seconds);
}
console.log(
  "Verified WMAP pixels",
  wmap.pixels,
  "DR16Q",
  q.count,
  "tiled galaxies",
  rows.length,
  "trajectories",
  Object.keys(month.records).length,
);

const field = read("reports/hudf.json");
for (const file of read("tools/field/sources.json")) {
  const local = ".originals/hudf/" + file.url.split("/").pop();
  assert.equal(hash(fs.readFileSync(local)), file.sha256);
}
for (const [name, ext] of [
  ["catalog", "json"],
  ["image", "jpg"],
  ["footprint", "png"],
]) {
  const digest = field[name];
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.equal(
    hash(fs.readFileSync("public/cache/" + digest + "." + ext)),
    digest,
  );
}
const udf = read("public/cache/" + field.catalog + ".json");
assert.equal(udf.rows.length, 2221);
assert.equal(new Set(udf.rows.map((v) => v.id)).size, 2221);
assert.equal(udf.rows.filter((v) => v.old.length).length, 35);
assert.equal(
  udf.rows.reduce((n, v) => n + v.lines.length, 0),
  10166,
);
for (const v of udf.rows) {
  assert.ok(v.x >= 0 && v.x < udf.size && v.y >= 0 && v.y < udf.size);
  assert.ok(v.conf >= 1 && v.conf <= 3 && v.depth > 0 && Number.isFinite(v.z));
  assert.ok(v.lines.every((line) => line[6] >= 3 && line[5] > 0));
}
const sample = udf.rows.find((v) => v.id === 1037),
  s = udf.spectrum;
assert.equal(s.flux.length, 3721);
assert.equal(s.variance.length, s.flux.length);
assert.equal(udf.rows.find((v) => v.id === 8213).old[0][1], 6.565839);
assert.ok(
  Math.abs(sample.x - 2695.63719) < 0.001 &&
    Math.abs(sample.y - 2410.65173) < 0.001,
);
for (const name of ["OII3726", "OII3729", "OIII5007"]) {
  const peak = sample.lines.find((l) => l[0] === name)[2];
  const i = Math.round((peak - s.start) / s.step);
  assert.ok(s.flux[i] > 100 && s.variance[i] > 0);
}
console.log(
  "Verified Hubble/MUSE",
  udf.rows.length,
  "sources and",
  s.flux.length,
  "spectral samples",
);
