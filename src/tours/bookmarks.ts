import { z } from "zod";
import c from "../../data/curated/chapter.json";
import pin from "../../data/curated/frame.json";
import maps from "../../data/curated/maps.json";
import { initial } from "./chapter";
const num = z.number().finite();
export const camera = z.object({
  t: num.min(0).max(75),
  lon: num.min(-180).max(0),
  fov: num.min(20).max(100),
  yaw: num,
  pitch: num.min(-80).max(80),
  zoom: num.positive().max(30),
  x: num,
  y: num,
  compare: z.boolean(),
  orbit: z.union([z.literal(0), num.min(82000).max(5000000)]),
});
export function readCamera() {
  try {
    return camera.parse(JSON.parse(localStorage.getItem("chapter1") || "null"));
  } catch {
    return initial;
  }
}
export function bookmark(v: typeof initial, available: string[]) {
  const surface = v.t >= 42,
    photo = v.t < 26;
  const assets = photo
    ? [pin]
    : maps.filter(
        (m) =>
          available.includes(m.target) && (!surface || m.target === "Jupiter"),
      );
  return {
    version: 1,
    epoch: c.utc,
    frame: photo ? "JunoCam native frame" : "IAU_EUROPA",
    target: 599,
    observer: surface
      ? {
          body: 502,
          longitudeEast: v.lon,
          latitude: c.latitude,
          eyeMeters: c.eye,
        }
      : null,
    orientation: [v.yaw, v.pitch],
    fov: v.fov,
    exposure: 1,
    catalogRevision: assets.map((a) => a.sha256).join("."),
    assetIds: assets.map((a) => a.productId),
    view: v,
    credits: assets.map((a) => ({ credit: a.credit, source: a.publisherPage })),
    description: photo
      ? "Enhanced color, viewport crop"
      : surface
        ? "Geometric view, illustrative terrain, historical cloud map"
        : "Geometric view with historical maps",
  };
}
export const bookmarkSchema = z.object({
  version: z.literal(1),
  epoch: z.literal(c.utc),
  view: camera,
  assetIds: z.array(z.string()),
  catalogRevision: z.string(),
});
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function jsonDownload(data: unknown, name: string) {
  download(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    name,
  );
}
export function capture(canvas: HTMLCanvasElement, photo: boolean) {
  const source = canvas.parentElement?.querySelector("img");
  const out = document.createElement("canvas");
  if (photo) {
    if (!source?.naturalWidth) throw Error("Photograph unavailable");
    const dpr = Math.min(1.5, devicePixelRatio),
      r = source.getBoundingClientRect();
    out.width = innerWidth * dpr;
    out.height = innerHeight * dpr;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = "#030406";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.scale(dpr, dpr);
    ctx.drawImage(source, r.x, r.y, r.width, r.height);
  }
  return new Promise<Blob>((resolve, reject) =>
    (photo ? out : canvas).toBlob(
      (b) => (b ? resolve(b) : reject(Error("Export failed"))),
      "image/png",
    ),
  );
}
