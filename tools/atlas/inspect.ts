import fs from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { buildLayers, draw } from "../../src/atlas/draw";
import { centerFor, stops } from "../../src/atlas/space";
Object.assign(globalThis, { window: { devicePixelRatio: 1 } });
const data = JSON.parse(fs.readFileSync("public/cache/atlas.json", "utf8"));
const layers = buildLayers(data);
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
