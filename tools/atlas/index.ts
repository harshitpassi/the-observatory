import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  partition,
  position,
  type Index,
  type Tile,
} from "../../src/atlas/octree";
import type { Catalog, Row } from "../../src/atlas/space";
import { publish } from "../ingest/atomic";
const base = "public/cache/",
  dir = base + "spatial/";
fs.mkdirSync(dir, { recursive: true });
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const catalog: Catalog = JSON.parse(
  fs.readFileSync(base + "atlas.json", "utf8"),
);
const source = catalog.galaxies;
const ledger = JSON.parse(
  fs.readFileSync("reports/atlas.json", "utf8"),
).galaxies;
assert.equal(hash(JSON.stringify(source.data)), ledger.rowsSha256);
const started = performance.now();
const root = partition(source.data, (rows) => {
  const raw = JSON.stringify(rows),
    key = hash(raw);
  if (!fs.existsSync(dir + key + ".json")) publish(dir + key + ".json", rows);
  return key;
});
let leaves = 0,
  maxLeaf = 0;
function verify(t: Tile): Row[] {
  let rows: Row[];
  if (t.children) rows = t.children.flatMap(verify);
  else {
    leaves++;
    maxLeaf = Math.max(maxLeaf, t.count);
    rows = JSON.parse(fs.readFileSync(dir + t.file + ".json", "utf8"));
    assert.equal(hash(JSON.stringify(rows)), t.file);
    for (const r of rows)
      assert.ok(
        position(r)
          .toArray()
          .every((v, i) => Math.abs(v - t.center[i]) <= t.half + 1e-4),
      );
  }
  assert.equal(rows.length, t.count);
  return rows;
}
const all = verify(root);
const canonical = (rows: Row[]) => rows.map((x) => JSON.stringify(x)).sort();
assert.deepEqual(canonical(all), canonical(source.data));
const rowKey = (r: Row) => r[0];
const byId = new Map(all.map((r) => [rowKey(r), r]));
for (let i = 0; i < 100; i++) {
  const row = source.data[Math.floor((i * source.data.length) / 100)];
  assert.deepEqual(byId.get(rowKey(row)), row);
}
const index: Index = {
  version: 1,
  root,
  hash: ledger.rowsSha256,
  credit: ledger.credit,
  selection: ledger.selected,
  preview: all.filter((_, i) => i % 16 === 0),
};
publish(
  base + "spatial.json",
  { ...catalog, galaxies: { ...source, data: index.preview }, index },
  true,
);
const report = {
  hash: index.hash,
  rows: all.length,
  leaves,
  maxLeaf,
  preview: index.preview.length,
  matchedSample: 100,
  elapsedMs: performance.now() - started,
  peakProcessRSSBytes: process.resourceUsage().maxRSS * 1024,
  platform: process.platform,
  architecture: process.arch,
  node: process.version,
};
publish("reports/spatial-index.json", report);
console.log(report);
