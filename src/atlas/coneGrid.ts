import { read } from "../field/resource";
import meta from "../../reports/des-cone.json";
export const { width: w, height: h } = meta;
const rad = Math.PI / 180,
  d = meta.center[1] * rad;
export const cell = (x: number, y: number) => x + y * w;
export function gridAt(ra: number, dec: number) {
  const a = (ra - meta.center[0]) * rad,
    b = dec * rad;
  const x = Math.cos(b) * Math.cos(a),
    y = Math.cos(b) * Math.sin(a),
    z = Math.sin(b);
  return [
    Math.floor(w / 2 - Math.atan2(y, x * Math.cos(d) + z * Math.sin(d)) / rad),
    Math.floor(h / 2 - (z * Math.cos(d) - x * Math.sin(d)) / rad),
  ];
}
export function skyAt(x: number, y: number) {
  const a = (w / 2 - x - 0.5) * rad,
    z = (h / 2 - y - 0.5) * rad,
    t = Math.sqrt(1 - z * z);
  const u = t * Math.cos(a),
    v = t * Math.sin(a);
  return [
    (360 +
      meta.center[0] +
      Math.atan2(v, u * Math.cos(d) - z * Math.sin(d)) / rad) %
      360,
    Math.asin(u * Math.sin(d) + z * Math.cos(d)) / rad,
  ];
}
type Input = {
  area: number[];
  slices: { totals: number[]; columns: number[][] }[];
};
export type Grid = { totals: number[]; fields: Float64Array[] };
export async function loadCone(signal: AbortSignal): Promise<Grid[]> {
  const data: Input = JSON.parse(
    new TextDecoder().decode(await read(meta.key, "json", signal)),
  );
  if (data.area.length !== w * h || data.slices.length !== meta.bands)
    throw Error("Invalid cone dimensions");
  const area = Float64Array.from(data.area);
  return data.slices.map(({ columns: [idx, ...cols], totals }) => {
    const fields = cols.map((c) => {
      const a = new Float64Array(w * h);
      idx.forEach((k, i) => (a[k] = c[i]));
      return a;
    });
    fields.push(area);
    return { fields, totals };
  });
}
export type Mode = "weighted" | "raw" | "control" | "coverage";
export function measure(
  grid: Grid,
  x: number,
  lo: number,
  hi: number,
  span: number,
  mode: Mode,
) {
  const { totals: t, fields: f } = grid;
  const sum = (
    j: number,
    left: number,
    right: number,
    bottom: number,
    top: number,
  ) => {
    let value = 0;
    for (let y = bottom; y <= top; y++)
      for (let i = left; i <= right; i++) value += f[j][cell(i, y)];
    return value;
  };
  const local = (j: number) => sum(j, x, x, lo, hi);
  const pool = (j: number) =>
    sum(
      j,
      Math.max(0, x - span),
      Math.min(w - 1, x + span),
      Math.max(0, lo - span),
      Math.min(h - 1, hi + span),
    );
  const area = local(6),
    coverage = area / (hi - lo + 1),
    support = local(3) + local(4);
  const control = mode === "control",
    index = mode === "raw" ? 0 : 1;
  const observed = pool(control ? 3 : index);
  const expected = control
    ? (pool(4) * t[3]) / t[4]
    : ((pool(3) + pool(4)) * t[index]) / (t[3] + t[4]);
  const ok =
    coverage >= 0.3 &&
    support >= 20 &&
    expected > 0 &&
    (!control || local(4) >= 10);
  return {
    value: mode === "coverage" ? coverage : ok ? observed / expected : null,
    area,
    coverage,
    support,
    observed,
    expected,
    raw: local(0),
    example: local(5),
  };
}
