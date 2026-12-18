const pi = Math.PI;
function spread(x: number) {
  let result = 0;
  for (let bit = 0; bit < 11; bit++) result |= ((x >> bit) & 1) << (2 * bit);
  return result;
}
const offsets = Array.from({ length: 2048 }, (_, i) => spread(i));
export function pixel(l: number, b: number, order: 9 | 11 = 9) {
  const t = (((l % 360) + 360) % 360) / 90,
    z = Math.sin((b * pi) / 180),
    a = Math.abs(z),
    n = 1 << order,
    last = n - 1;
  let face, x, y;
  if (a <= 2 / 3) {
    const p = Math.floor(n * (0.5 + t - 0.75 * z)),
      m = Math.floor(n * (0.5 + t + 0.75 * z));
    const top = p >> order,
      bottom = m >> order;
    face = top === bottom ? top | 4 : top < bottom ? top : bottom + 8;
    x = m & last;
    y = last - (p & last);
  } else {
    const segment = Math.floor(t),
      f = t - segment,
      s = n * Math.sqrt(3 * (1 - a));
    const p = Math.min(last, Math.floor(f * s)),
      m = Math.min(last, Math.floor((1 - f) * s));
    face = segment + (z > 0 ? 0 : 8);
    x = z > 0 ? last - m : p;
    y = z > 0 ? last - p : m;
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
const emissionColors = [
  [8, 16, 35],
  [28, 49, 92],
  [40, 107, 143],
  [48, 165, 173],
  [157, 210, 166],
  [246, 197, 101],
  [255, 244, 204],
];
export function renderSky(
  ctx: CanvasRenderingContext2D,
  values: Float32Array,
  offset: number,
  range: number,
  multiplier = 1000,
  maskOnly = false,
  native = false,
  parentBits = 0,
  transfer?: (value: number) => number,
  sequential = false,
) {
  const palette = sequential ? emissionColors : colors;
  const { width: w, height: h } = ctx.canvas,
    img = ctx.createImageData(w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const sky = native
        ? { index: j * w + i }
        : skyAt((i + 0.5) / w, (j + 0.5) / h, offset);
      if (!sky) continue;
      const v = values[sky.index >> parentBits] * multiplier;
      if (maskOnly || !Number.isFinite(v)) {
        const k = 4 * (j * w + i);
        img.data.set(
          Number.isFinite(v) ? [115, 198, 211, 255] : [37, 44, 56, 255],
          k,
        );
        continue;
      }
      const t = Math.max(
          0,
          Math.min(6, transfer ? 6 * transfer(v) : 3 + (3 * v) / range),
        ),
        a = Math.min(5, Math.floor(t)),
        k = 4 * (i + j * w);
      for (let c = 0; c < 3; c++)
        img.data[k + c] =
          palette[a][c] * (1 - t + a) + palette[a + 1][c] * (t - a);
      img.data[k + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
}

// Inverse gnomonic projection. Local east points left, Galactic north up.
export function patchAt(
  lon: number,
  lat: number,
  x: number,
  y: number,
  halfAngle = 5,
) {
  const rad = pi / 180,
    b = lat * rad,
    t = Math.tan(halfAngle * rad);
  const east = (1 - 2 * x) * t,
    north = (1 - 2 * y) * t;
  const a = Math.cos(b) - north * Math.sin(b),
    z = Math.sin(b) + north * Math.cos(b);
  const l = (lon + Math.atan2(east, a) / rad + 360) % 360;
  const latitude = Math.atan2(z, Math.hypot(a, east)) / rad;
  return { lon: l, lat: latitude, index: pixel(l, latitude, 11) };
}

// Solve the Mollweide latitude equation by bisection, stable near poles.
export function skyPosition(lon: number, lat: number, offset: number) {
  if (![lon, lat, offset].every(Number.isFinite) || Math.abs(lat) >= 90)
    throw new RangeError("Longitude is undefined at a pole");
  const target = pi * Math.sin((lat * pi) / 180);
  let a = -pi / 2,
    b = pi / 2;
  for (let k = 0; k < 56; k++) {
    const t = (a + b) / 2;
    if (2 * t + Math.sin(2 * t) < target) a = t;
    else b = t;
  }
  const theta = (a + b) / 2;
  const delta = ((((lon - offset + 180) % 360) + 360) % 360) - 180;
  return [0.5 - (delta * Math.cos(theta)) / 360, (1 - Math.sin(theta)) / 2];
}
