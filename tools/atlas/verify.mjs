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
