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
