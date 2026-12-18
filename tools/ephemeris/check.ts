import states from "../../data/curated/states.json";
import { observer, moon, interpolate } from "../../src/astro";
import { Vector3 } from "three";
import fs from "node:fs";
const site = observer(-76);
const checks = [];
for (const [a, b, limit] of [
  ["502", "599", 5],
  ["399", "10", 100],
  ["599", "10", 100],
] as const) {
  const even = (id: keyof typeof states) =>
    states[id].rows.filter((_, i) => i % 2 === 0);
  const x = even(a),
    y = even(b);
  let max = 0;
  for (let i = 1; i < 1009; i += 2) {
    const err = (id: keyof typeof states, r: number[][]) =>
      new Vector3(...interpolate(r, i * 600, 1200)).sub(
        new Vector3(...states[id].rows[i]),
      );
    max = Math.max(max, err(a, x).distanceTo(err(b, y)));
  }
  if (max >= limit) throw Error("Interpolation limit exceeded");
  checks.push({
    pair: [a, b],
    samples: 504,
    knotSeconds: 1200,
    maximumErrorKm: max,
    limitKm: limit,
  });
}
const report = {
  diameterDeg: site.angle,
  elevationDeg: site.alt,
  solarElevationDeg: site.solar,
  moonDeg: moon,
  ratio: site.angle / moon,
  checks,
};
fs.writeFileSync("reports/geometry.json", JSON.stringify(report, null, 2));
console.log(report);
