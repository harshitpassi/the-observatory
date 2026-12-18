import { prepare } from "./maps";
import fs from "node:fs";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { frame, type Frame } from "../../src/catalog";
import europa from "../../data/curated/europa.json";
import pin from "../../data/curated/frame.json";
const base = "public/cache/",
  manifest = base + "frames.json";
fs.mkdirSync(base, { recursive: true });
const read = (p: string, f: any = []) =>
  fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : f;
function save(p: string, v: unknown) {
  fs.writeFileSync(p + ".tmp", JSON.stringify(v, null, 2));
  fs.renameSync(p + ".tmp", p);
}
async function get(url: string, n = 0): Promise<Response> {
  const u = new URL(url.replace(/^http:/, "https:"));
  if (
    ![
      "images-api.nasa.gov",
      "images-assets.nasa.gov",
      "science.nasa.gov",
    ].includes(u.host) ||
    u.protocol !== "https:" ||
    n > 4
  )
    throw Error("Unreviewed host or redirect limit");
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(u, {
        redirect: "manual",
        signal: AbortSignal.timeout(20000),
      });
      if (r.status >= 300 && r.status < 400)
        return get(new URL(r.headers.get("location")!, u).href, n + 1);
      if (r.ok) return r;
      if (r.status === 429) {
        const delay = Number(r.headers.get("retry-after") || 1);
        if (delay > 30 || !Number.isFinite(delay)) throw Error("Retry later");
        await new Promise((f) => setTimeout(f, delay * 1000));
      }
      throw Error("HTTP " + r.status);
    } catch (e) {
      if (i >= 2 || String(e).includes("Retry later")) throw e;
      await new Promise((f) =>
        setTimeout(f, 500 * 2 ** i + Math.random() * 500),
      );
    }
  }
}
async function validate(x: Frame, b: Buffer) {
  if (createHash("sha256").update(b).digest("hex") !== x.sha256)
    throw Error("Checksum mismatch");
  const info = await sharp(b, { failOn: "warning" }).stats();
  const { width, height } = await sharp(b).metadata();
  if (!info || width !== x.dimensionsPx[0] || height !== x.dimensionsPx[1])
    throw Error("Invalid dimensions");
}
const action = process.argv[2],
  frames: Frame[] = read(manifest).map((x: unknown) => frame.parse(x));
async function ingest(x: Frame) {
  const path = base + x.sha256 + ".jpg";
  const b = fs.existsSync(path)
    ? fs.readFileSync(path)
    : Buffer.from(await (await get(x.downloadUrl)).arrayBuffer());
  await validate(x, b);
  if (!fs.existsSync(path)) {
    fs.writeFileSync(path + ".tmp", b);
    fs.renameSync(path + ".tmp", path);
  }
  if (fs.existsSync(manifest))
    fs.copyFileSync(manifest, manifest + ".previous");
  const next = [x, ...frames.filter((y) => y.id !== x.id)];
  save(manifest, next);
  frames.splice(0, frames.length, ...next);
}
if (action === "maps") {
  await prepare();
} else if (action === "verify") {
  if (
    ![pin, europa].every((p) =>
      frames.some((x) => x.sha256 === p.sha256 && x.credit === p.credit),
    )
  )
    throw Error("Missing Juno chapter frame");
  for (const x of frames)
    await validate(x, fs.readFileSync(base + x.sha256 + ".jpg"));
  await prepare(true);
  console.log("Frames and both chapter maps verified");
} else if (action === "review") {
  console.table(
    read(base + "queue.json").map((x: any) => ({
      ...x,
      difference: frames.some((f) => f.productId === x.id)
        ? "in catalog"
        : "unreviewed",
    })),
  );
  if (process.argv[3] === "--import")
    await ingest(frame.parse(read(process.argv[4])));
} else {
  const report = read("reports/source-coverage.json", {});
  for (const target of process.argv
    .filter((_, i, a) => a[i - 1] === "--target")
    .concat(process.argv.length === 3 ? ["Jupiter", "Europa"] : [])) {
    if (!["Jupiter", "Europa"].includes(target))
      throw Error("Unsupported chapter target");
    const product = target === "Jupiter" ? pin : europa;
    const entries: any[] = [];
    let url =
        "https://images-api.nasa.gov/search?q=JunoCam&media_type=image&page=1",
      pages = 0,
      rejected = 0;
    const run: any = {
      provider: "NASA Image and Video Library",
      target,
      interval: "all indexed dates",
      query: url,
      errors: [],
      lastSuccess: report[target]?.lastSuccess ?? null,
    };
    try {
      while (url && pages < 10) {
        const { collection: c } = (await (await get(url)).json()) as any;
        for (const item of c.items) {
          const d = item.data[0];
          if (
            !d.title.includes(target) ||
            !d.description?.includes("JunoCam") ||
            /illustration|artist|graphic|animation|diagram/i.test(d.description)
          ) {
            rejected++;
            continue;
          }
          entries.push({
            id: d.nasa_id,
            title: d.title,
            preview: item.links?.[0]?.href,
            assets: item.href,
            rights: "pending",
            capture: null,
          });
        }
        pages++;
        url = c.links?.find((x: any) => x.rel === "next")?.href;
      }
      {
        const hit = entries.find((x) => x.id === product.id);
        if (
          !hit ||
          !((await (await get(hit.assets)).json()) as string[]).some(
            (u) => u.replace("http:", "https:") === product.downloadUrl,
          )
        )
          throw Error("Pinned original absent");
        await ingest(frame.parse(product));
      }
      run.lastSuccess = new Date().toISOString();
      save(base + target + ".json", entries);
    } catch (e) {
      run.errors.push(String(e));
      process.exitCode = 1;
    }
    const selected = fs.existsSync(base + product.sha256 + ".jpg")
      ? [product]
      : [];
    Object.assign(run, {
      pages,
      more: !!url,
      rejected,
      candidates: entries.length,
      selected: selected.map((x) => x.id),
      publisher: selected[0]?.publisherPage ?? null,
      newestVerifiedCapture: selected[0]?.capture.end ?? null,
      newestRelease: selected[0]?.published ?? null,
      map:
        read(base + "maps.json").find((m: any) => m.target === target)
          ?.productId ?? "missing",
      attempt: new Date().toISOString(),
    });
    report[target] = run;
    console.log(run);
    fs.appendFileSync("reports/runs.jsonl", JSON.stringify(run) + "\n");
    save("reports/source-coverage.json", report);
    save(base + "health.json", report);
    fs.writeFileSync(
      "reports/" + target + ".md",
      "# " +
        target +
        "\n\n" +
        Object.entries(run)
          .map(([k, v]) => "- " + k + " — " + JSON.stringify(v))
          .join("\n"),
    );
  }
  save(base + "queue.json", [
    ...read(base + "Jupiter.json"),
    ...read(base + "Europa.json"),
  ]);
}
