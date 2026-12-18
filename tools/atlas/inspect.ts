import { positions } from "../../src/atlas/quasars";
import fs from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { buildLayers, draw } from "../../src/atlas/draw";
import { centerFor, stops } from "../../src/atlas/space";
Object.assign(globalThis, { window: { devicePixelRatio: 1 } });
const data = JSON.parse(fs.readFileSync("public/cache/atlas.json", "utf8"));
const layers = buildLayers(data);
layers.quasars = positions(
  JSON.parse(fs.readFileSync("public/cache/quasars.json", "utf8")),
);
for (const [i, [name, width]] of stops.entries()) {
  const image = createCanvas(1440, 900);
  Object.assign(image, { clientWidth: 1440, clientHeight: 900 });
  const log = Math.log10(width);
  const hits = draw(
    image as unknown as HTMLCanvasElement,
    {
      log,
      center: centerFor(log),
      yaw: 0.55,
      tilt: 0.87,
      selected: i === 0 ? "Europa" : "",
      slab: 1.35,
    },
    layers,
  );
  console.log(name, hits.length);
  fs.writeFileSync(
    "reports/render-atlas-" + i + ".png",
    image.toBuffer("image/png"),
  );
}

import { renderSky } from "../../src/sky/healpix";
const bytes = fs.readFileSync("public/cache/wmap.bin");
const sky = createCanvas(1536, 768);
renderSky(
  sky.getContext("2d") as unknown as CanvasRenderingContext2D,
  new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4),
  0,
  250,
);
fs.writeFileSync("reports/render-wmap.png", sky.toBuffer("image/png"));
