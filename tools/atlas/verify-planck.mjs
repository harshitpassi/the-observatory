import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const read = (file) => JSON.parse(fs.readFileSync(file));
const report = read("reports/planck.json");
const refs = read("tests/planck-reference.json");
const raw = ".originals/planck/smica.fits";
const h = createHash("sha256");
for await (const chunk of fs.createReadStream(raw)) h.update(chunk);
assert.equal(h.digest("hex"), report.sha256);
const fd = fs.openSync(raw, "r");
function checked(key, count) {
  const data = fs.readFileSync("public/cache/planck/" + key + ".bin");
  assert.equal(data.byteLength, count * 4);
  assert.equal(createHash("sha256").update(data).digest("hex"), key);
  return data;
}
for (const [c, layer] of Object.values(report.layers).entries()) {
  const overview = checked(layer.overview, 3145728);
  assert.equal(layer.tiles.length, 192);
  let count = 0,
    masked = 0;
  for (const [tile, key] of layer.tiles.entries()) {
    const data = checked(key, 262144);
    for (const ref of refs.filter((r) => r[2] >> 18 === tile)) {
      const index = ref[2],
        row = Buffer.alloc(16 * 40);
      assert.equal(
        fs.readSync(fd, row, 0, row.length, 8640 + (index >> 4) * 640),
        640,
      );
      const samples = Array.from({ length: 16 }, (_, k) =>
        row.readFloatBE(40 * k + (c === 0 ? 12 : 16)) === 1
          ? row.readFloatBE(40 * k + 4 * c)
          : NaN,
      );
      const native = samples[index % 16];
      assert.equal(native, ref[3 + c] ?? NaN);
      assert.equal(data.readFloatLE((index % 262144) * 4), native);
      assert.equal(
        overview.readFloatLE((index >> 4) * 4),
        Math.fround(samples.reduce((a, b) => a + b, 0) / 16),
      );
      count++;
      if (Number.isNaN(native)) masked++;
    }
  }
  assert.equal(count, 128);
  assert.ok(masked > 0 && masked < count);
}
fs.closeSync(fd);
for (const s of Object.values(read("reports/planck-spectra.json"))) {
  const b = fs.readFileSync(
    ".originals/planck/" + s.url.split("COM_PowerSpect_CMB-")[1],
  );
  assert.equal(createHash("sha256").update(b).digest("hex"), s.sha256);
  assert.deepEqual(
    b
      .toString()
      .trim()
      .split("\n")
      .slice(1)
      .map((row) => row.trim().split(/\s+/).map(Number)),
    s.bins,
  );
}
console.log(
  "Verified Planck FITS, 576 native tiles, 384 reference samples and parents, 215 power bins",
);
