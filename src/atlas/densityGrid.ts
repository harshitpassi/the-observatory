import { covered, type Voids } from "./voids";
import { seeded, volume } from "./voidProfile";
export type Mask = Pick<Voids, "mask" | "bounds">;
export type Point = { x: number; y: number; z: number };
export type Slice = {
  center: Point;
  angle: number;
  offset: number;
  depth: number;
  sigma: number;
  cell: number;
};
export const side = 241,
  mid = 120;
export function basis(s: Slice) {
  const a = (s.angle * Math.PI) / 180,
    c = Math.cos(a),
    t = Math.sin(a);
  const { x, y, z } = s.center;
  return {
    project: (p: Point) => [
      y - p.y,
      (p.x - x) * c + (p.z - z) * t,
      (p.z - z) * c - (p.x - x) * t - s.offset,
    ],
    world: (u: number, v: number, w: number) => ({
      x: x + v * c - (w + s.offset) * t,
      y: y - u,
      z: z + v * t + (w + s.offset) * c,
    }),
  };
}
export function randomCatalog(mask: Mask, count: number) {
  const r = seeded(43107),
    xyz = new Float64Array(count * 3);
  const [lo, hi] = mask.bounds;
  if (!mask.mask.includes("1") || hi <= lo) throw Error("Empty mask");
  // Rejection in a uniform spherical volume. Retain the identical angular selection.
  for (let i = 0; i < count;) {
    const phi = 2 * Math.PI * r(),
      t = 2 * r() - 1,
      d = Math.cbrt(lo ** 3 + r() * (hi ** 3 - lo ** 3)),
      p = d * Math.sqrt(1 - t * t);
    const x = p * Math.cos(phi),
      y = p * Math.sin(phi),
      z = d * t;
    if (covered(mask, x, y, z)) {
      xyz[3 * i] = x;
      xyz[3 * i + 1] = y;
      xyz[3 * i + 2] = z;
      i++;
    }
  }
  return xyz;
}
export function kernel(scale: number) {
  const pad = Math.ceil(3 * scale);
  const k = Float64Array.from({ length: 2 * pad + 1 }, (_, i) =>
    Math.exp(-0.5 * ((i - pad) / scale) ** 2),
  );
  const sum = k.reduce((a, b) => a + b, 0);
  return k.map((x) => x / sum);
}
export function smooth(a: Float64Array, n: number, k: Float64Array) {
  const pad = k.length >> 1;
  const tmp = new Float64Array(a.length),
    out = new Float64Array(side * side);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < side; i++) {
      let sum = 0;
      for (let h = 0; h < k.length; h++) sum += a[j * n + i + h] * k[h];
      tmp[j * n + i + pad] = sum;
    }
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      let sum = 0;
      for (let h = 0; h < k.length; h++)
        sum += tmp[(j + h) * n + i + pad] * k[h];
      out[j * side + i] = sum;
    }
  return out;
}
export function grid(
  mask: Mask,
  observed: Float64Array,
  control: Float64Array,
  s: Slice,
) {
  const k = kernel(s.sigma / s.cell),
    pad = k.length >> 1,
    n = side + 2 * pad,
    origin = mid + pad;
  const { world, project } = basis(s);
  const support = new Float64Array(n * n),
    onPlane = new Uint8Array(side * side);
  const samples = Math.ceil(s.depth / 2);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = (i - origin) * s.cell,
        v = (j - origin) * s.cell;
      let hits = 0;
      for (let l = 0; l < samples; l++) {
        const p = world(u, v, s.depth * ((l + 0.5) / samples - 0.5));
        if (covered(mask, p.x, p.y, p.z)) hits++;
      }
      support[j * n + i] = hits / samples;
      if (i >= pad && i < n - pad && j >= pad && j < n - pad) {
        const p = world(u, v, 0);
        onPlane[(j - pad) * side + i - pad] = +covered(mask, p.x, p.y, p.z);
      }
    }
  const coverage = smooth(support, n, k),
    expected = (observed.length / 3 / volume(mask)) * s.depth * s.cell ** 2;
  function layer(points: Float64Array) {
    const counts = new Float64Array(n * n);
    let total = 0;
    for (let i = 0; i < points.length; i += 3) {
      const [u, v, w] = project({
        x: points[i],
        y: points[i + 1],
        z: points[i + 2],
      });
      if (Math.abs(w) > s.depth / 2) continue;
      const x = Math.round(u / s.cell) + origin,
        y = Math.round(v / s.cell) + origin;
      if (x < 0 || x >= n || y < 0 || y >= n) continue;
      counts[y * n + x]++;
      if (x >= pad && x < n - pad && y >= pad && y < n - pad) total++;
    }
    return { total, raw: smooth(counts, n, k).map((v) => v / expected) };
  }
  return {
    onPlane,
    coverage,
    observed: layer(observed),
    control: layer(control),
  };
}
export type DensityGrid = ReturnType<typeof grid>;
export function measure(g: DensityGrid, i: number, random: boolean) {
  const support = g.coverage[i],
    raw = (random ? g.control : g.observed).raw[i];
  return {
    support,
    raw,
    inside: !!g.onPlane[i],
    corrected: g.onPlane[i] && support >= 0.5 ? raw / support : null,
  };
}
