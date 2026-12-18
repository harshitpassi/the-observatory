import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { Matrix3 } from "three";
import sharp from "sharp";
import { sceneValues, shader } from "../../src/render/sky";
import { distance } from "../../src/tours/chapter";
import c from "../../data/curated/chapter.json";
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "observatory-"));
const tmp = (s: string) => path.join(cwd, s);
const shots = [
  ["orbit", 35, 0, 0],
  ["horizon", 55, 0, 0],
  ["comparison", 65, 0, 0],
  ["takeover", 65, -3, 4],
  ["far-side", 65, 0, 0],
] as const;
try {
  const maps = JSON.parse(fs.readFileSync("public/cache/maps.json", "utf8"));
  for (const m of maps) {
    const data = await sharp("public/cache/" + m.levels.at(-1).sha256 + ".png")
      .toColourspace("srgb")
      .removeAlpha()
      .flip()
      .raw()
      .toBuffer();
    fs.writeFileSync(tmp(m.target === "Jupiter" ? "j.raw" : "e.raw"), data);
  }
  fs.writeFileSync(
    tmp("sky.frag"),
    "#version 150\nout vec4 outputColor;\n" +
      shader
        .replaceAll("texture2D(", "texture(")
        .replaceAll("gl_FragColor", "outputColor")
        .replace(
          "if(land<.5)col=",
          "if(compare<0.){outputColor=vec4(vec3(depth<1.e10?1.:0.),1.);return;} if(land<.5)col=",
        ),
  );
  const projections = [300000, 480000, 667000].flatMap((dist) =>
    [50, 65].map((fov) => ({ dist, fov })),
  );
  const values = shots.flatMap(([name, t, yaw, pitch]) => {
    const s = sceneValues(
      t,
      name === "far-side" ? -180 : c.longitude,
      60,
      yaw,
      pitch,
      distance(t),
      t >= 60,
      1440,
      900,
    );
    return [
      ...new Matrix3()
        .fromArray(c.europaToJupiter.flat())
        .transpose()
        .toArray(),
      ...s.forward,
      ...s.rightward,
      ...s.upward,
      ...s.j,
      ...s.e,
      ...s.sun,
      ...s.zenith,
      s.lens,
      s.land,
      s.compare,
    ];
  });
  for (const { dist, fov } of projections) {
    const s = sceneValues(35, c.longitude, fov, 0, 0, dist, false, 1440, 900);
    values.push(
      ...new Matrix3()
        .fromArray(c.europaToJupiter.flat())
        .transpose()
        .toArray(),
      ...s.forward,
      ...s.rightward,
      ...s.upward,
      ...s.j,
      ...s.e,
      ...s.sun,
      ...s.zenith,
      s.lens,
      s.land,
      -1,
    );
  }
  fs.writeFileSync(tmp("values.bin"), new Float32Array(values));
  execFileSync("clang", [
    "tools/render/inspect.c",
    "-framework",
    "OpenGL",
    "-o",
    tmp("inspect"),
  ]);
  execFileSync(tmp("inspect"), [], { cwd, stdio: "inherit" });
  for (const [i, [name]] of shots.entries()) {
    const data = fs.readFileSync(tmp(i + ".rgba"));
    await sharp(data, { raw: { width: 1440, height: 900, channels: 4 } })
      .flip()
      .png()
      .toFile("reports/render-" + name + ".png");
  }
  const results = projections.map(({ dist, fov }, i) => {
    const data = fs.readFileSync(tmp(shots.length + i + ".rgba"));
    const expected =
      (1440 * Math.tan(Math.asin(71492 / dist))) /
      Math.tan((fov * Math.PI) / 360);
    let measured = 0;
    for (let x = 0; x < 1440; x++)
      if (data[(450 * 1440 + x) * 4] > 127) measured++;
    const error = Math.abs(measured / expected - 1);
    if (error >= 0.01)
      throw Error(
        "Diameter check failed " +
          JSON.stringify({ dist, fov, expected, measured }),
      );
    return { dist, fov, expected, measured, error };
  });
  fs.writeFileSync("reports/projection.json", JSON.stringify(results, null, 2));
  console.table(results);
} finally {
  fs.rmSync(cwd, { recursive: true, force: true });
}
