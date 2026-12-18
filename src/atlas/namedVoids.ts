// Kirshner et al. (1987) B1950 14h50m +46° converted to ICRS with Astropy FK4.
// Positions in h^-1 Mpc use the same flat Omega_m = 0.315 model as the tracers.
export const bootes = {
  name: "Boötes Void",
  ra: 222.94583921,
  dec: 45.79553268,
  x: -78.13119923,
  y: -72.72056317,
  z: 109.74283588,
  re: 31,
  d: 153.0890415,
  url: "https://articles.adsabs.harvard.edu/pdf/1987ApJ...314..493K",
};
export const eridanus = {
  name: "Eridanus",
  x: 389.1151676,
  y: 436.7318846,
  z: -217.96784936,
  re: 220,
  d: 624.22378682,
  url: "https://arxiv.org/abs/1405.1566",
};
// A conservative lower bound on separation from any direction in the footprint.
// Walk from a cell center to its edge in latitude then longitude. Angular
// separation is at most that path length, even across the equatorial double cell.
export function footprintGap(
  mask: string,
  point: { x: number; y: number; z: number },
) {
  const r = Math.hypot(point.x, point.y, point.z),
    rad = Math.PI / 180;
  let gap = 180;
  for (let i = 0; i < mask.length; i++)
    if (mask[i] === "1") {
      const k = (i % 180) - 90,
        a = (Math.floor(i / 180) + 0.5) * rad,
        b = (k + Math.sign(k) * 0.5) * rad;
      const dot =
        ((point.x * Math.cos(a) + point.y * Math.sin(a)) * Math.cos(b) +
          point.z * Math.sin(b)) /
        r;
      const extent = k === 0 ? 1.5 : 1;
      gap = Math.min(
        gap,
        Math.acos(Math.max(-1, Math.min(1, dot))) / rad - extent,
      );
    }
  return Math.max(0, gap);
}
export function modelDistance(z: number) {
  let sum = 0;
  for (let i = 0; i <= 128; i++)
    sum +=
      (i === 0 || i === 128 ? 1 : i % 2 ? 4 : 2) /
      Math.sqrt(0.315 * (1 + (i * z) / 128) ** 3 + 0.685);
  return (2997.92458 * sum * z) / 384;
}
