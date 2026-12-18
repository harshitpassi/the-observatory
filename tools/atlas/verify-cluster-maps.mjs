import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
const read = (name) => JSON.parse(fs.readFileSync("reports/" + name + ".json"));
for (const name of ["sz", "rass"]) {
  const { tiles, hashes, accepted } = read(name);
  for (const [id, digest] of Object.entries(hashes)) {
    const h = createHash("sha256");
    for await (const chunk of fs.createReadStream(
      ".originals/clusters/" + id + ".fits",
    ))
      h.update(chunk);
    assert.equal(h.digest("hex"), digest);
  }
  let count = 0;
  assert.equal(tiles.length, 192);
  for (const key of tiles) {
    const bytes = fs.readFileSync("public/cache/planck/" + key + ".bin");
    assert.equal(bytes.length, 2097152);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), key);
    const m = new Float32Array(bytes.buffer, bytes.byteOffset, 524288);
    for (let i = 0; i < 262144; i++) {
      const a = m[i],
        b = m[i + 262144];
      if (Number.isNaN(a) && Number.isNaN(b)) continue;
      if (
        !Number.isFinite(a) ||
        !Number.isFinite(b) ||
        (name === "rass" && (a < 0 || b <= 0))
      )
        throw Error("Invalid cluster map pixel " + key + " " + i);
      count++;
    }
  }
  assert.equal(count, accepted);
  console.log(name, "192 verified tiles,", count, "unmasked samples per layer");
}
