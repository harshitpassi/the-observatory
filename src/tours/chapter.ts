import c from "../../data/curated/chapter.json";
export const initial = {
  t: 0,
  lon: c.longitude,
  fov: 60,
  yaw: 0,
  pitch: 0,
  zoom: 1,
  x: 0,
  y: 0,
  compare: true,
  orbit: 0,
};
export const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(v, b));
export function distance(t: number) {
  return 166000 * Math.pow(10, clamp((t - 26) / 15, 0, 1));
}
export const stages = [
  ["Clouds", 0],
  ["Full frame", 12],
  ["Orbit", 26],
  ["Surface", 42],
  ["Compare", 60],
] as const;
