import { Vector3 as V } from "three";
import c from "../../data/curated/chapter.json";
export const rad = Math.PI / 180,
  J = new V(...c.j),
  S = new V(...c.sun),
  moon = diameter(1737.4, c.moonDistance);
export function diameter(radius: number, d: number) {
  return (2 * Math.asin(radius / d)) / rad;
}
export function observer(lon: number) {
  const up = new V(Math.cos(lon * rad), Math.sin(lon * rad), 0);
  const [a, b] = c.bodies[502].radii;
  const site = new V(a * a * up.x, b * b * up.y, 0)
    .divideScalar(Math.hypot(a * up.x, b * up.y))
    .addScaledVector(up, c.eye / 1000);
  const j = J.clone().sub(site),
    sun = S.clone().sub(site);
  const elevation = (v: V) => 90 - v.angleTo(up) / rad;
  return {
    up,
    j,
    sun,
    angle: diameter(71492, j.length()),
    alt: elevation(j),
    solar: elevation(sun),
  };
}
export function interpolate(rows: number[][], seconds: number, step = 600) {
  const i = Math.min(Math.floor(seconds / step), rows.length - 2),
    t = seconds / step - i;
  if (i < 0 || t > 1 || !Number.isFinite(t))
    throw RangeError("Outside coverage");
  const a = rows[i],
    b = rows[i + 1];
  return [0, 1, 2].map(
    (k) =>
      (1 - t) ** 2 * ((1 + 2 * t) * a[k] + t * step * a[k + 3]) +
      t * t * ((3 - 2 * t) * b[k] + (t - 1) * step * b[k + 3]),
  );
}
