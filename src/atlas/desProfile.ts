import { pixel } from "../sky/healpix";
import { direction, gal } from "./space";
export const radii = [2, 5, 10, 15, 20, 30];
export const bands = 30,
  side = 40;
// The map is a Lambert azimuthal equal-area plane. East is left.
const rad = Math.PI / 180;
export const desOrigin = { ra: 48.29990842, dec: -20.43730437 };
export const edge = (i: number) => (6 + i) / 40;
export const bounds = (i: number) =>
  edge(i).toFixed(3) + " < z ≤ " + edge(i + 1).toFixed(3);
export type Galaxy = [
  id: number,
  ra: number,
  dec: number,
  z: number,
  error: number,
  weight: number,
  mag: number,
  lum: number,
  s0: number,
  s1: number,
  s2: number,
  s3: number,
];
export type Survey = {
  fields: ComparisonField[];
  rows: number;
  positive: number;
  area: number[];
  pixels: number[];
  weighted: number[][];
  counts: number[][];
  draws: number[][][];
  summary: { count: number[][]; sum: number[][]; squares: number[][] };
  objects: Galaxy[];
};
export function radiusOnMap(degrees: number) {
  return (2 * Math.sin((degrees * rad) / 2)) / rad;
}
export function toMap(ra: number, dec: number) {
  const a = (ra - desOrigin.ra) * rad,
    b = dec * rad,
    d = desOrigin.dec * rad;
  const x = Math.cos(a) * Math.cos(b),
    z = Math.sin(b);
  const k = Math.sqrt(2 / (1 + x * Math.cos(d) + z * Math.sin(d))) / rad;
  return [
    side / 2 - k * Math.cos(b) * Math.sin(a),
    side / 2 - k * (z * Math.cos(d) - x * Math.sin(d)),
  ];
}
const center = direction(desOrigin.ra, desOrigin.dec),
  east = direction(desOrigin.ra + 90, 0),
  north = direction(desOrigin.ra, desOrigin.dec + 90);
const gx = gal(0, 0),
  gy = gal(90, 0),
  gz = gal(0, 90);
export function fromMap(x: number, y: number) {
  const u = (side / 2 - x) * rad,
    v = (side / 2 - y) * rad;
  const q = u * u + v * v,
    scale = Math.sqrt(1 - q / 4);
  const vec = center
    .clone()
    .multiplyScalar(1 - q / 2)
    .addScaledVector(east, u * scale)
    .addScaledVector(north, v * scale);
  const ra = (360 + Math.atan2(vec.y, vec.x) / rad) % 360,
    dec = Math.asin(vec.z) / rad;
  const l = (360 + Math.atan2(vec.dot(gy), vec.dot(gx)) / rad) % 360,
    b = Math.asin(vec.dot(gz)) / rad;
  return { ra, dec, l, b, index: pixel(l, b, 9) >> 4 };
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
// Annuli are disjoint. The shared DES mask supplies effective area, including partial pixels.
export function compareSurvey(
  s: Survey,
  aperture: number,
  local: boolean,
  weighted: boolean,
) {
  const area = sum(s.area.slice(0, aperture + 1));
  const start = local ? 5 : aperture + 1,
    end = local ? 6 : 7;
  const control = sum(s.area.slice(start, end));
  const coverage = area / (Math.PI * radiusOnMap(radii[aperture]) ** 2);
  const slices = Array.from({ length: bands }, (_, i) => {
    const totals = (a: number[][]) => {
      const v = a.map((row) => row[i]);
      return [sum(v.slice(0, aperture + 1)), sum(v.slice(start, end))];
    };
    const [count, others] = totals(s.summary.count);
    const [observed, ref] = weighted ? totals(s.summary.sum) : [count, others];
    const [variance, refVar] = weighted
      ? totals(s.summary.squares)
      : [count, others];
    const expected = (area * ref) / control;
    const ratio = expected > 0 ? observed / expected : null;
    const error =
      ratio !== null
        ? Math.sqrt(variance / expected ** 2 + (ratio ** 2 * refVar) / ref ** 2)
        : null;
    const samples = s.draws
      .map((m) => {
        const [a, b] = totals(m);
        return b > 0 ? (a * control) / (area * b) : null;
      })
      .filter((x): x is number => x !== null);
    return {
      count,
      others,
      observed,
      expected,
      ratio,
      error,
      samples,
      mean: ref / control,
    };
  });
  return { area, control, coverage, slices };
}
export function mapSample(
  s: Survey,
  bin: number,
  i: number,
  weighted: boolean,
  mean: number,
) {
  const area = s.pixels[i],
    value = (weighted ? s.weighted : s.counts)[bin][i];
  return area >= 0.5 && mean > 0 ? value / (area * mean) : null;
}

export type ComparisonField = {
  id: number;
  ra: number;
  dec: number;
  area: number;
  sum: number[];
  count: number[];
};
export function fieldDensities(
  fields: ComparisonField[],
  bin: number,
  weighted: boolean,
) {
  return fields
    .map((f) => ({ ...f, density: (weighted ? f.sum : f.count)[bin] / f.area }))
    .sort((a, b) => a.density - b.density);
}
export function microwaveIndices(n: 10 | 40) {
  const start = 20 - n / 2;
  return Uint32Array.from(
    { length: 400 * 400 },
    (_, i) =>
      fromMap(
        start + (n * ((i % 400) + 0.5)) / 400,
        start + (n * (Math.floor(i / 400) + 0.5)) / 400,
      ).index,
  );
}
