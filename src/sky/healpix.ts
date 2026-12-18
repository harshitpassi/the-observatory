const pi = Math.PI;
function spread(x: number) {
  let result = 0;
  for (let bit = 0; bit < 9; bit++) result |= ((x >> bit) & 1) << (2 * bit);
  return result;
}
const offsets = Array.from({ length: 512 }, (_, i) => spread(i));
export function pixel(l: number, b: number) {
  const t = (((l % 360) + 360) % 360) / 90,
    z = Math.sin((b * pi) / 180),
    a = Math.abs(z),
    n = 512;
  let face, x, y;
  if (a <= 2 / 3) {
    const p = Math.floor(n * (0.5 + t - 0.75 * z)),
      m = Math.floor(n * (0.5 + t + 0.75 * z));
    const top = p >> 9,
      bottom = m >> 9;
    face = top === bottom ? top | 4 : top < bottom ? top : bottom + 8;
    x = m & 511;
    y = 511 - (p & 511);
  } else {
    const segment = Math.floor(t),
      f = t - segment,
      s = n * Math.sqrt(3 * (1 - a));
    const p = Math.min(511, Math.floor(f * s)),
      m = Math.min(511, Math.floor((1 - f) * s));
    face = segment + (z > 0 ? 0 : 8);
    x = z > 0 ? 511 - m : p;
    y = z > 0 ? 511 - p : m;
  }
  return face * n * n + offsets[x] + 2 * offsets[y];
}
export function skyAt(x: number, y: number, offset: number) {
  const v = 1 - 2 * y,
    cos = Math.sqrt(Math.max(0, 1 - v * v));
  if (!cos || Math.abs(2 * x - 1) > cos) return null;
  const lat =
    (Math.asin(Math.max(-1, Math.min(1, (2 * (Math.asin(v) + v * cos)) / pi))) *
      180) /
    pi;
  const lon = (offset + ((1 - 2 * x) * 180) / cos + 720) % 360;
  return { lon, lat, index: pixel(lon, lat) };
}
const colors = [
  [13, 22, 77],
  [47, 122, 191],
  [141, 209, 225],
  [243, 237, 204],
  [250, 178, 84],
  [193, 62, 37],
  [80, 12, 38],
];
export function renderSky(
  ctx: CanvasRenderingContext2D,
  values: Float32Array,
  offset: number,
  range: number,
) {
  const { width: w, height: h } = ctx.canvas,
    img = ctx.createImageData(w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const sky = skyAt((i + 0.5) / w, (j + 0.5) / h, offset);
      if (!sky) continue;
      const v = values[sky.index] * 1000;
      if (!Number.isFinite(v)) continue;
      const t = Math.max(0, Math.min(6, 3 + (3 * v) / range)),
        a = Math.min(5, Math.floor(t)),
        k = 4 * (i + j * w);
      for (let c = 0; c < 3; c++)
        img.data[k + c] =
          colors[a][c] * (1 - t + a) + colors[a + 1][c] * (t - a);
      img.data[k + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
}
