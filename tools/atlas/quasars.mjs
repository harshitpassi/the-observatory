import fs from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const url =
  "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=VII%2F289%2Fdr16q&-out=SDSS,RAJ2000,DEJ2000,z&z=3..7&-out.max=unlimited";
const path = ".originals/dr16q.tsv";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const raw = fs.existsSync(path)
  ? fs.readFileSync(path, "utf8")
  : await (await fetch(url, { signal: AbortSignal.timeout(180000) })).text();
const records = raw.split(/\r?\n/).filter((s) => /^\d/.test(s));
const sourceRowsSha256 = hash(records.join("\n") + "\n");
assert.equal(
  sourceRowsSha256,
  "603deeef6a9d0cdc544ac21d530a5e85ce0a9cc3e9bbfcad6f7b39e188ddd0f3",
);
const rows = records.map((s) => {
  const [id, a, b, v] = s.split("\t"),
    ra = +a,
    dec = +b,
    z = +v;
  assert.ok(
    id.length === 18 &&
      ra >= 0 &&
      ra < 360 &&
      Math.abs(dec) <= 90 &&
      z >= 3 &&
      z <= 7,
  );
  return [id, ra, dec, z];
});
const json = JSON.stringify(rows);
fs.mkdirSync(".originals", { recursive: true });
fs.mkdirSync("public/cache", { recursive: true });
if (!fs.existsSync(path)) fs.writeFileSync(path, raw);
fs.writeFileSync("public/cache/quasars.json.tmp", json);
fs.renameSync("public/cache/quasars.json.tmp", "public/cache/quasars.json");
const report = {
  url,
  source: "Lyke et al. (2020) SDSS DR16Q via CDS VizieR VII/289/dr16q",
  selection:
    "3 ≤ best available z ≤ 7. No additional quality cuts. J2000 angles in degrees.",
  sourceRowsSha256,
  sha256: hash(json),
  count: rows.length,
  maxZ: Math.max(...rows.map((r) => r[3])),
};
fs.writeFileSync("reports/quasars.json", JSON.stringify(report, null, 2));
console.log(report);
