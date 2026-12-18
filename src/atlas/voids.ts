export type Method = "VoidFinder" | "VIDE" | "REVOLVER";
export type VoidRow = {
  id: number;
  x: number;
  y: number;
  z: number;
  ra: number;
  dec: number;
  re: number;
  d: number;
  edge: number;
  share?: number;
  parts?: [number, number, number, number][];
};
export type Voids = Record<Method, VoidRow[]> & {
  mask: string;
  bounds: [number, number];
};
export function covered(
  data: Pick<Voids, "mask" | "bounds">,
  x: number,
  y: number,
  z: number,
) {
  const d = Math.hypot(x, y, z);
  if (!d || d > data.bounds[1] || d < data.bounds[0]) return false;
  const ra = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const dec = (Math.asin(z / d) * 180) / Math.PI;
  return (
    data.mask[Math.floor(ra) * 180 + Math.min(179, Math.floor(dec + 90))] ===
    "1"
  );
}
export function sectionRadius(radius: number, offset: number) {
  return Math.sqrt(Math.max(0, radius * radius - offset * offset));
}
export function separation(a: VoidRow, b: VoidRow) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
