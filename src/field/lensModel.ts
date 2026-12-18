import { distanceAt } from "../atlas/quasars";
export type Arc = {
  id: string;
  source: string;
  region: string;
  flag: string;
  qp: number;
  qf: number | null;
  z: number | null;
  ra: number;
  dec: number;
  x: number;
  y: number;
  u: number;
  v: number;
  dx: number;
  dy: number;
  ax: number;
  ay: number;
  kappa: number;
  gamma: number;
  weights: number[];
  uncover: Pick<Arc, "ax" | "ay" | "u" | "v" | "dx" | "dy" | "kappa" | "gamma">;
};
export type LensData = {
  rows: Arc[];
  image: string;
  depth: string;
  bands: { name: string; median: number; exposure: number }[];
  width: number;
  height: number;
  uncover: LensData["model"];
  model: {
    key: string;
    zl: number;
    width: number;
    height: number;
    center: number[];
  };
};
export function families(rows: Arc[]) {
  const map = new Map<string, Arc[]>(),
    seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.id) || !row.source || row.id.slice(0, -1) !== row.source)
      throw Error("Bad image association");
    seen.add(row.id);
    const list = map.get(row.source) ?? [];
    if (list.length && list[0].z !== row.z)
      throw Error("Conflicting redshifts");
    list.push(row);
    map.set(row.source, list);
  }
  return map;
}
export function efficiency(z: number, zl: number) {
  if (!Number.isFinite(z) || z <= zl || zl <= 0)
    throw Error("Source must be behind lens");
  return 1 - distanceAt(zl).mpc / distanceAt(z).mpc;
}
export function determinant(k: number, g: number, q: number) {
  return (1 - q * k) ** 2 - (q * g) ** 2;
}
export function projectSource(arcs: Arc[], q: number) {
  if (!arcs.length) throw Error("Empty lens system");
  const points = arcs.map((a) => ({
    id: a.id,
    x: a.u - q * a.ax,
    y: a.v - q * a.ay,
  }));
  const x = points.reduce((s, p) => s + p.x, 0) / points.length,
    y = points.reduce((s, p) => s + p.y, 0) / points.length;
  const rms = Math.sqrt(
    points.reduce((s, p) => s + (p.x - x) ** 2 + (p.y - y) ** 2, 0) /
      points.length,
  );
  return { points, x, y, rms };
}
export function magnificationGrid(values: Float32Array, q: number) {
  if (values.length % 2) throw Error("Incomplete shear pair");
  const rgba = new Uint8ClampedArray(values.length * 2);
  for (let i = 0; i < values.length; i += 2) {
    const d = determinant(values[i], values[i + 1], q);
    const v = Math.min(1, Math.max(0, -Math.log(Math.abs(d)) / Math.log(30)));
    const k = i * 2;
    rgba[k] = 10 + v * (d < 0 ? 245 : 70) + Math.max(0, v - 0.8) * 550;
    rgba[k + 1] = 17 + v * (d < 0 ? 136 : 205);
    rgba[k + 2] = 28 + v * (d < 0 ? 65 : 212);
    rgba[k + 3] = Number.isFinite(d) ? 255 : 0;
  }
  return rgba;
}
