// Independent integral of the real spherical harmonics on the NESTED grid.
// No healpy transforms or Python environment are used by this check.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
const json = (path) => JSON.parse(fs.readFileSync("reports/" + path + ".json"));
const data = json("matched"),
  { stats, rows } = data;
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
assert.equal(data.wmapSha256, json("wmap").originalSha256);
assert.equal(data.sources["smica.fits"].sha256, json("planck").sha256);
for (const [name, source] of Object.entries(data.sources)) {
  if (name !== "smica.fits")
    assert.equal(
      hash(fs.readFileSync(".originals/planck/" + name)),
      source.sha256,
    );
}
function load(key) {
  const bytes = fs.readFileSync("public/cache/planck/" + key + ".bin");
  assert.equal(hash(bytes), key);
  assert.equal(bytes.length, stats.total * 4);
  return new Float32Array(bytes.buffer, bytes.byteOffset, stats.total);
}
const p = load(data.maps.planck),
  w = load(data.maps.wmap);
const n = data.nside,
  area = (4 * Math.PI) / stats.total;
assert.equal(n, 128);
assert.equal(stats.total, 12 * n * n);
const last = 17,
  stride = last + 1;
const init = () => new Float64Array(stride * stride);
const pr = init(),
  pi = init(),
  wr = init(),
  wi = init();
const jr = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4],
  jp = [1, 3, 5, 7, 0, 2, 4, 6, 1, 3, 5, 7];
function unpack(i) {
  let v = 0;
  for (let b = 0; b < 7; b++) v |= ((i >> (2 * b)) & 1) << b;
  return v;
}
let count = 0,
  square = 0,
  pp = 0,
  ww = 0,
  pw = 0,
  sp = 0,
  sw = 0;
for (let i = 0; i < p.length; i++) {
  assert.equal(Number.isFinite(w[i]), Number.isFinite(p[i]));
  if (!Number.isFinite(w[i])) continue;
  count++;
  square += (w[i] - p[i]) ** 2;
  pp += p[i] ** 2;
  ww += w[i] ** 2;
  pw += p[i] * w[i];
  sp += p[i];
  sw += w[i];
  const face = Math.floor(i / (n * n)),
    x = unpack(i),
    y = unpack(i >> 1);
  const ring = jr[face] * n - x - y - 1,
    nr = Math.min(n, ring, 4 * n - ring);
  const z =
    ring < n
      ? 1 - nr ** 2 / (3 * n * n)
      : ring > 3 * n
        ? nr ** 2 / (3 * n * n) - 1
        : ((2 * n - ring) * 2) / (3 * n);
  const phi = ((jp[face] + (x - y) / nr) * Math.PI) / 4;
  let diagonal = 1;
  for (let m = 0; m <= last; m++) {
    const c = Math.cos(m * phi),
      s = Math.sin(m * phi);
    let prev = 0,
      cur = diagonal;
    for (let l = m; l <= last; l++) {
      const k = l * stride + m,
        real = c * cur,
        imag = s * cur;
      pr[k] += p[i] * real;
      pi[k] += p[i] * imag;
      wr[k] += w[i] * real;
      wi[k] += w[i] * imag;
      const next = ((2 * l + 1) * z * cur - (l + m) * prev) / (l - m + 1);
      prev = cur;
      cur = next;
    }
    diagonal *= -(2 * m + 1) * Math.sqrt(1 - z * z);
  }
}
assert.equal(count, stats.accepted);
assert.ok(Math.abs(Math.sqrt(square / count) - stats.rms) < 1e-6);
assert.ok(
  Math.abs(
    (pw - (sp * sw) / count) /
      Math.sqrt((pp - sp ** 2 / count) * (ww - sw ** 2 / count)) -
      stats.correlation,
  ) < 1e-8,
);
assert.equal(rows.length, last - 1);
for (const [j, row] of rows.entries()) {
  const l = j + 2;
  assert.equal(l, row.ell);
  let norm = 1,
    cross = 0,
    autoP = 0,
    autoW = 0;
  for (let m = 0; m <= l; m++) {
    const k = l * stride + m;
    const factor =
      (((norm * (m === 0 ? 1 : 2) * area ** 2) / (4 * Math.PI)) * l * (l + 1)) /
      (2 * Math.PI);
    cross += factor * (pr[k] * wr[k] + pi[k] * wi[k]);
    autoP += factor * (pr[k] ** 2 + pi[k] ** 2);
    autoW += factor * (wr[k] ** 2 + wi[k] ** 2);
    norm /= (l - m) * (l + m + 1);
  }
  for (const [actual, expected] of [
    [cross, row.cross],
    [autoP, row.planck],
    [autoW, row.wmap],
  ])
    assert.ok(
      Math.abs(actual - expected) < 0.0001,
      `ℓ ${l} got ${actual}, expected ${expected}`,
    );
  assert.ok(row.lo < row.model && row.model < row.hi);
}
assert.ok(data.maxSimulationMeanErrorSE < 4);
console.log(
  "Independently integrated 16 cross and 32 auto multipoles from",
  count,
  "matched pixels",
);
