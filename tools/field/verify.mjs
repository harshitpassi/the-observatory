import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const verify = (file, key) => {
  const bytes = fs.readFileSync(file);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), key, file);
  return bytes;
};
const read = (path) => JSON.parse(fs.readFileSync(path));
const report = read("reports/jades.json");
const inputs = read("tools/field/jades-sources.json");
for (const [name, info] of Object.entries(inputs)) {
  assert.match(name, /^[a-z0-9_-]+\.fits$/);
  verify(".originals/jades/" + name, info.sha256);
}
const rows = JSON.parse(
  verify("public/cache/" + report.catalog + ".json", report.catalog),
);
assert.equal(rows.length, 1984);
assert.equal(new Set(rows.map((v) => v.key)).size, 1984);
assert.equal(rows.filter((v) => v.samples).length, 61);
assert.equal(
  rows.reduce((n, v) => n + (v.samples?.length ?? 0), 0),
  43066,
);
assert.equal(
  rows.reduce((n, v) => n + v.lines.length, 0),
  6321,
);
for (const v of rows) {
  assert.ok(v.x >= 0 && v.x < 5250 && v.y >= 0 && v.y < 5250);
  assert.ok(["A", "B", "C", "D", "E"].includes(v.flag));
  assert.ok(v.z === null || (Number.isFinite(v.z) && v.z > 0));
  if (v.flag === "E") assert.equal(v.z, null);
  assert.equal(!!v.samples, v.z >= 7 && ["A", "B", "C"].includes(v.flag));
  assert.ok(
    v.lines.every(([, f, e]) => Number.isFinite(f) && e > 0 && f / e >= 3),
  );
  if (v.samples) {
    assert.equal(inputs[v.key + ".fits"].url, v.url);
    assert.ok(
      v.samples.every(
        ([w, f, e], i) =>
          Number.isFinite(w) &&
          (!i || v.samples[i - 1][0] < w) &&
          (f === null || Number.isFinite(f)) &&
          (e === null || e > 0),
      ),
    );
  }
}
const first = rows.find((v) => v.key === "goods-s-ultradeep_20128771");
assert.equal(first.z, 13.2);
assert.equal(first.flag, "C");
assert.equal(first.match, 128771);
assert.equal(rows.filter((v) => v.match === first.match).length, 2);
assert.ok(Math.abs(first.samples[250][1] - 0.22382015909345584) < 1e-12);
console.log(
  "Verified JADES DR4",
  rows.length,
  "targets,",
  report.samples,
  "PRISM samples",
);

const camera = read("reports/nircam.json");
const ranges = read("tools/field/jades-ranges.json");
assert.equal(Object.keys(ranges).length, 84);
for (const [name, key] of Object.entries(ranges)) {
  assert.match(name, /^f(150|277|444)w\.(head|rows[0-9]+)$/);
  verify(".originals/jades/" + name, key);
}
assert.ok(camera.maxInterpolationErrorPixels < 0.0001);
assert.ok(camera.validPixels > 0 && camera.validPixels <= 5250 ** 2);
const brightness = JSON.parse(
  verify("public/cache/" + camera.brightness + ".json", camera.brightness),
);
assert.equal(Object.keys(brightness).length, rows.length);
for (const v of rows)
  assert.ok(
    brightness[v.key].length === 3 &&
      brightness[v.key].every((x) => x === null || Number.isFinite(x)),
  );
const sharp = (await import("sharp")).default;
for (const [key, ext] of [
  [camera.image, "jpg"],
  [camera.missing, "png"],
]) {
  const raw = verify("public/cache/" + key + "." + ext, key);
  const meta = await sharp(raw).metadata();
  assert.deepEqual([meta.width, meta.height], [5250, 5250]);
  if (ext === "png") {
    const alpha = await sharp(raw).extractChannel("alpha").raw().toBuffer();
    assert.equal(
      alpha.reduce((n, v) => n + Number(v === 0), 0),
      camera.validPixels,
    );
  }
}
console.log(
  "Verified NIRCam SCI cutouts",
  Object.keys(ranges).length,
  "ranges and",
  camera.validPixels,
  "three-band pixels",
);
const alignment = read("reports/registration.json");
assert.deepEqual(alignment.images, [
  read("reports/hudf.json").image,
  camera.image,
]);
assert.ok(
  alignment.holdout > 250 &&
    alignment.medianBefore > 3 &&
    alignment.medianAfter < 1,
);
assert.ok(
  alignment.checks.hudf.pairs > 250 && alignment.checks.jades.pairs > 250,
);
console.log(
  "Verified translation on",
  alignment.holdout,
  "withheld pairs, median residual",
  alignment.medianAfter,
  "pixels",
);
