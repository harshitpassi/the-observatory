import fs from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const verify = process.argv.includes("--verify"),
  root = ".originals/clusters/",
  hash = (b) => createHash("sha256").update(b).digest("hex");
const sources = {};
function table(file, id, count, digest) {
  const path = root + file + ".tsv",
    url =
      "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=" +
      encodeURIComponent(id) +
      "&-out.all&-out.max=unlimited";
  const fresh = !fs.existsSync(path) && !verify;
  if (fresh) {
    fs.mkdirSync(root, { recursive: true });
    execFileSync("curl", ["-fsSL", "--retry", "3", "-o", path + ".tmp", url]);
  }
  const lines = fs
    .readFileSync(path + (fresh ? ".tmp" : ""), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith("#"));
  assert.equal(hash(lines.join("\n") + "\n"), digest);
  assert.equal(lines.length, count + 3);
  if (fresh) fs.renameSync(path + ".tmp", path);
  const names = lines[0].split("\t");
  sources[file] = { id, url, count, tableSha256: digest };
  return lines.slice(3).map((l) => {
    const v = l.split("\t");
    assert.equal(v.length, names.length);
    return Object.fromEntries(names.map((k, i) => [k, v[i].trim()]));
  });
}
function angle(v) {
  const [a, b, c] = v.split(/ +/).map(Number);
  return (v.startsWith("-") ? -1 : 1) * (Math.abs(a) + b / 60 + c / 3600);
}
const x = table(
  "mcxc",
  "J/A+A/534/A109/mcxc",
  1743,
  "03ea6f03c72e080bc9a069c535e1d409053514f61171c90e362aae84b573be16",
).map((r) => ({
  id: r.MCXC,
  name: r.AName,
  other: r.OName,
  ra: 15 * angle(r.RAJ2000),
  dec: angle(r.DEJ2000),
  z: +r.z,
  mass: +r.M500,
  radius: +r.R500,
  lum: +r.L500,
  cat: r.Cat,
  notes: r.Notes,
}));
const p = table(
  "psz",
  "J/A+A/594/A27/psz2",
  1653,
  "50e3e7b410387cdf437e3fd4fec3cf39f0c40fa6c1d01d29f1b7aa2e02a09f90",
).map((r) => ({
  id: r.Name,
  mcxc: r.MCXC,
  ra: +r.RAJ2000,
  dec: +r.DEJ2000,
  z: +r.z > 0 ? +r.z : null,
  mass: r.MSZ ? +r.MSZ : null,
  lower: r.e_MSZ ? +r.e_MSZ : null,
  upper: r.E_MSZ ? +r.E_MSZ : null,
  y: +r.Y5R500,
  error: +r.e_Y5R500,
  snr: +r.SNR,
  posError: +r.e_pos,
  infrared: +r.f_IR,
  val: +r.Val,
  zID: r.zID,
  notes: r.Comment,
}));
const ids = new Set(x.map((r) => r.id)),
  links = p.filter((r) => r.mcxc);
assert.equal(ids.size, 1743);
assert.equal(new Set(p.map((r) => r.id)).size, 1653);
assert.ok(links.every((r) => ids.has(r.mcxc)));
assert.ok(
  [...x, ...p].every(
    (v) =>
      v.ra >= 0 &&
      v.ra < 360 &&
      Math.abs(v.dec) <= 90 &&
      (v.z === null || v.z > 0),
  ),
);
assert.ok(
  p.every(
    (r) =>
      r.snr >= 4.5 &&
      r.y > 0 &&
      r.error > 0 &&
      (r.z === null ? r.mass === null : r.mass > 0),
  ),
);
assert.ok(x.every((r) => r.radius > 0 && r.mass > 0 && r.lum > 0));
const bytes = JSON.stringify({ x, p }),
  sha256 = hash(bytes),
  out = "public/cache/" + sha256 + ".json";
const metadata = {
  sources,
  sha256,
  links: links.length,
  linkedClusters: new Set(links.map((v) => v.mcxc)).size,
  skyOnly: p.filter((r) => r.z === null).length,
};
assert.deepEqual(
  [metadata.links, metadata.linkedClusters, metadata.skyOnly],
  [551, 550, 559],
);
if (verify) {
  assert.deepEqual(
    JSON.parse(fs.readFileSync("reports/clusters.json")),
    metadata,
  );
  assert.equal(hash(fs.readFileSync(out)), sha256);
} else {
  fs.mkdirSync("public/cache", { recursive: true });
  fs.writeFileSync(out + ".tmp", bytes);
  fs.renameSync(out + ".tmp", out);
  fs.writeFileSync(
    "reports/clusters.json",
    JSON.stringify(metadata, null, 2) + "\n",
  );
}
console.log(
  "MCXC",
  x.length,
  "PSZ2",
  p.length,
  "associations",
  links.length,
  "sky only",
  metadata.skyOnly,
);
