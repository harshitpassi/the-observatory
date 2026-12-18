export const coldSpot = { lon: 209, lat: -57 };
const jr = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4],
  jp = [1, 3, 5, 7, 0, 2, 4, 6, 1, 3, 5, 7];
const unpack = Array.from({ length: 16384 }, (_, i) => {
  let v = 0;
  for (let b = 0; b < 7; b++) v |= ((i >> (2 * b)) & 1) << b;
  return v;
});
export function radialProfile(
  p: Float32Array,
  w: Float32Array,
  lon: number,
  lat: number,
) {
  const n = 128,
    rad = Math.PI / 180;
  if (p.length !== 12 * n * n || w.length !== p.length)
    throw Error("Expected two NSIDE 128 maps");
  const rings = Array.from({ length: 20 }, () => ({
    p: 0,
    w: 0,
    count: 0,
    total: 0,
  }));
  const z0 = Math.sin(lat * rad),
    c = Math.cos(lat * rad),
    cut = Math.cos(20 * rad);
  for (let i = 0; i < p.length; i++) {
    const face = i >> 14,
      x = unpack[i & 16383],
      y = unpack[(i >> 1) & 8191];
    const ring = jr[face] * n - x - y - 1,
      nr = Math.min(n, ring, 4 * n - ring);
    const z =
      ring < n
        ? 1 - nr ** 2 / (3 * n * n)
        : ring > 3 * n
          ? nr ** 2 / (3 * n * n) - 1
          : ((2 * n - ring) * 2) / (3 * n);
    const phi = ((jp[face] + (x - y) / nr) * Math.PI) / 4;
    const cos = z * z0 + Math.sqrt(1 - z * z) * c * Math.cos(phi - lon * rad);
    if (cos < cut) continue;
    const bin =
      rings[Math.min(19, Math.floor(Math.acos(Math.min(1, cos)) / rad))];
    bin.total++;
    if (!Number.isFinite(p[i]) || !Number.isFinite(w[i])) continue;
    bin.p += p[i];
    bin.w += w[i];
    bin.count++;
  }
  let a = 0,
    b = 0,
    count = 0,
    total = 0;
  return rings.map((r, i) => {
    a += r.p;
    b += r.w;
    count += r.count;
    total += r.total;
    return {
      radius: i + 1,
      p: count ? a / count : NaN,
      w: count ? b / count : NaN,
      count,
      total,
    };
  });
}
