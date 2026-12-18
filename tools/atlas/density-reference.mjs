import fs from "node:fs";
import {
  bootes,
  eridanus,
  footprintGap,
  modelDistance,
} from "../../src/atlas/namedVoids.ts";
import {
  grid,
  measure,
  mid,
  side,
  randomCatalog,
} from "../../src/atlas/densityGrid.ts";
import { profile, volume } from "../../src/atlas/voidProfile.ts";
function read(name, key) {
  const report = JSON.parse(fs.readFileSync("reports/" + name + ".json"));
  return JSON.parse(fs.readFileSync("public/cache/" + report[key] + ".json"));
}
const mask = read("vast", "catalog"),
  { rows } = read("tracers", "sha256");
const points = Float64Array.from(
  rows.filter((g) => g[10]).flatMap((g) => g.slice(7, 10)),
);
const random = randomCatalog(mask, points.length / 3);
const checks = [];
for (const [angle, offset, depth, sigma, cell] of [
  [0, 0, 30, 8, 1.25],
  [45, 0, 30, 8, 1.25],
  [0, 0, 30, 16, 1.25],
  [-50, 10, 60, 4, 2.5],
  [90, -35, 100, 16, 5],
]) {
  const s = { angle, offset, depth, sigma, cell, center: bootes };
  const field = grid(mask, points, random, s);
  const samples = [
    [0, 0],
    [15, 3],
    [-12, -9],
    [0, 32],
    [0, 38],
    [52, 22],
    [-32, 26],
    [0, 119],
  ].map(([u, v]) => ({
    u,
    v,
    ...measure(field, (mid + v) * side + mid + u, false),
  }));
  checks.push({ s, total: field.observed.total, samples });
}
console.log(
  JSON.stringify({
    bootes,
    eridanus,
    gap: footprintGap(mask.mask, eridanus),
    distances: [0.19, 0.22, 0.25].map(modelDistance),
    checks,
    bins: profile(mask, bootes, rows),
    volume: volume(mask),
  }),
);
