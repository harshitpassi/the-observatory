import { createHash } from "node:crypto";
import fs from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import sharp from "sharp";
import maps from "../../data/curated/maps.json";
import { z } from "zod";
const dir = "public/cache/",
  file = dir + "maps.json";
const schema = z.object({
  target: z.enum(["Jupiter", "Europa"]),
  credit: z.string().trim().min(12),
  productId: z.string().min(5),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  rights: z.literal("local-use-reviewed"),
  dimensionsPx: z.tuple([z.number().positive(), z.number().positive()]),
  projection: z.object({
    type: z.literal("simple cylindrical"),
    latitude: z.enum(["planetographic", "planetocentric"]),
    radii: z.tuple([
      z.number().positive(),
      z.number().positive(),
      z.number().positive(),
    ]),
    longitude: z.literal("west"),
    rightward: z.literal("decreasing west"),
    northUp: z.literal(true),
    mask: z.string().min(5),
    resolution: z.string().min(4),
    seam: z.literal("0°"),
    origin: z.number(),
    left: z.number(),
  }),
});
async function hash(path: string) {
  const h = createHash("sha256");
  for await (const b of fs.createReadStream(path)) h.update(b);
  return h.digest("hex");
}
async function download(url: string, out: string, depth = 0) {
  const u = new URL(url);
  if (
    depth > 3 ||
    u.protocol !== "https:" ||
    ![
      "planetarymaps.usgs.gov",
      "asc-pds-services.s3.us-west-2.amazonaws.com",
      "archive.stsci.edu",
    ].includes(u.host)
  )
    throw Error("Unapproved map host");
  const r = await fetch(u, {
    redirect: "manual",
    signal: AbortSignal.timeout(180000),
  });
  if (r.status >= 300 && r.status < 400)
    return await download(
      new URL(r.headers.get("location")!, u).href,
      out,
      depth + 1,
    );
  if (!r.ok || !r.body) throw Error("Map HTTP " + r.status);
  await pipeline(Readable.fromWeb(r.body as any), fs.createWriteStream(out));
}
export async function prepare(verify = false) {
  fs.mkdirSync(".originals", { recursive: true });
  fs.mkdirSync(dir, { recursive: true });
  const records = [];
  const previous = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : [];
  const disk = fs.statfsSync(".");
  console.log(
    "Free GiB",
    Math.round((disk.bavail * disk.bsize) / 2 ** 30),
    "· pinned source files ~203 MiB, derivatives <60 MiB",
  );
  for (const m of maps) {
    schema.parse(m);
    const path = ".originals/" + m.sha256 + ".tif";
    if (!verify && !fs.existsSync(path)) {
      await download(m.downloadUrl, path + ".tmp");
      if ((await hash(path + ".tmp")) !== m.sha256)
        throw Error("Unexpected map checksum");
      fs.renameSync(path + ".tmp", path);
    }
    if ((await hash(path)) !== m.sha256) throw Error("Corrupt " + m.target);
    const meta = await sharp(path).metadata();
    if (
      meta.width !== m.dimensionsPx[0] ||
      meta.height !== m.dimensionsPx[1] ||
      meta.depth !== "uchar"
    )
      throw Error("Raster geometry mismatch");
    const old = previous.find((x: any) => x.productId === m.productId);
    if (
      verify &&
      (!old ||
        Object.keys(m).some(
          (k) =>
            JSON.stringify(old[k]) !== JSON.stringify(m[k as keyof typeof m]),
        ))
    )
      throw Error("Unverified map geometry or metadata");
    const levels = [];
    for (const width of [1024, Math.min(4096, meta.width)]) {
      const name = m.target + "-" + width + ".png";
      let digest = old?.levels?.find((l: any) => l.width === width)?.sha256;
      if (!verify) {
        const tmp = dir + name + ".tmp";
        await sharp(path)
          .resize(width, width / 2, { fit: "fill" })
          .png()
          .toFile(tmp);
        digest = await hash(tmp);
        fs.renameSync(tmp, dir + digest + ".png");
      }
      if (!digest || (await hash(dir + digest + ".png")) !== digest)
        throw Error("Corrupt " + name);
      const image = await sharp(dir + digest + ".png").metadata();
      if (image.width !== width || image.height !== width / 2)
        throw Error("Invalid level");
      levels.push({ width, sha256: digest });
    }
    records.push({
      ...m,
      id: m.productId,
      checkedUtc: new Date().toISOString(),
      geometryRef: null,
      projectionRef: m.productId + "#projection",
      parentIds: [],
      processingRecipe: [
        "sharp " + sharp.versions.sharp,
        "libvips " + sharp.versions.vips,
        "Lanczos3 resize to 2:1, north up, east increasing right, display PNG",
      ],
      levels,
    });
    console.log(m.target, "verified", levels);
  }
  if (!verify) {
    fs.writeFileSync(file + ".tmp", JSON.stringify(records, null, 2));
    if (fs.existsSync(file)) fs.copyFileSync(file, file + ".previous");
    fs.renameSync(file + ".tmp", file);
  }
}
