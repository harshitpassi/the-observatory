import { covered, type Voids, type VoidRow } from "./voids";
export type Tracer = [
  id: number,
  zone: number,
  depth: number,
  edge: number,
  ra: number,
  dec: number,
  redshift: number,
  x: number,
  y: number,
  z: number,
  inside: number,
];
export type Tracers = { rows: Tracer[]; zones: [number, number, number][] };
type Mask = Pick<Voids, "mask" | "bounds">;
export const steps = 12,
  probes = 8192;
const rad = Math.PI / 180;
export function volume(data: Mask) {
  let angle = 0;
  for (let i = 0; i < data.mask.length; i++)
    if (data.mask[i] === "1") {
      // VAST casts declination to an integer before adding 90. Index 90
      // straddles the equator and index 0 only touches the south pole.
      const k = (i % 180) - 90;
      const lower = Math.max(-90, k <= 0 ? k - 1 : k);
      const upper = k >= 0 ? k + 1 : k;
      angle += rad * (Math.sin(upper * rad) - Math.sin(lower * rad));
    }
  return (angle * (data.bounds[1] ** 3 - data.bounds[0] ** 3)) / 3;
}
export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  };
}
// Independent isotropic draws uniform in volume within each shell.
export function support(
  data: Mask,
  center: Pick<VoidRow, "x" | "y" | "z" | "re">,
  bin: number,
  n = probes,
) {
  const next = seeded(0x5d550000 + bin),
    a = (bin / 4) ** 3,
    b = ((bin + 1) / 4) ** 3;
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const z = 2 * next() - 1,
      phi = 2 * Math.PI * next(),
      r = center.re * Math.cbrt(a + (b - a) * next()),
      rho = r * Math.sqrt(1 - z * z);
    if (
      covered(
        data,
        center.x + rho * Math.cos(phi),
        center.y + rho * Math.sin(phi),
        center.z + r * z,
      )
    )
      hits++;
  }
  return hits / n;
}
export function estimate(count: number, full: number, fraction: number) {
  const expected = full * fraction;
  const raw = full > 0 ? count / full : null;
  if (fraction < 0.2 || expected <= 0)
    return { raw, ratio: null, interval: null, expected };
  // Invert the one-sigma Poisson score test, including the empty-bin case.
  const half = Math.sqrt(count + 0.25);
  return {
    raw,
    ratio: count / expected,
    interval: [
      (count + 0.5 - half) / expected,
      (count + 0.5 + half) / expected,
    ],
    expected,
  };
}
export function profile(
  data: Mask,
  center: Pick<VoidRow, "x" | "y" | "z" | "re">,
  rows: Tracer[],
) {
  const counts = new Uint32Array(steps);
  let eligible = 0;
  for (const g of rows) {
    if (!g[10]) continue;
    eligible++;
    const dx = g[7] - center.x,
      dy = g[8] - center.y,
      dz = g[9] - center.z;
    const k = Math.floor(
      (4 * Math.sqrt(dx * dx + dy * dy + dz * dz)) / center.re,
    );
    if (k < steps) counts[k]++;
  }
  const density = eligible / volume(data);
  return Array.from(counts, (count, i) => {
    const fraction = support(data, center, i);
    const full =
      ((density * 4 * Math.PI) / 3) *
      (center.re / 4) ** 3 *
      ((i + 1) ** 3 - i ** 3);
    return { count, fraction, ...estimate(count, full, fraction) };
  });
}
