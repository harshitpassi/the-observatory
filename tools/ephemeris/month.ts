import fs from "node:fs";
import { createHash } from "node:crypto";
import solar from "../../data/curated/solar.json";
import { interpolate } from "../../src/astro";
import { publish } from "../ingest/atomic";
const seconds = 30 * 86400;
const startJD = 2460297.5;
const records: Record<string, { step: number; rows: number[][] }> = {};
const audit = [];
fs.mkdirSync(".originals/horizons", { recursive: true });
for (const { id, name, url } of solar) {
  let sample = [301, 501, 502, 503, 504, 602, 606, 901].includes(id) ? 5 : 30;
  for (;;) {
    const u = new URL(url);
    u.searchParams.set("START_TIME", "'2023-12-19 00:00'");
    u.searchParams.set("STOP_TIME", "'2024-01-18 00:00'");
    u.searchParams.set("STEP_SIZE", "'" + sample + " m'");
    const file =
      ".originals/horizons/" +
      createHash("sha256").update(u.href).digest("hex");
    let raw = "";
    for (let trial = 0; trial < 3; trial++) {
      try {
        raw = fs.existsSync(file)
          ? fs.readFileSync(file, "utf8")
          : await (
              await fetch(u, {
                redirect: "error",
                signal: AbortSignal.timeout(120000),
              })
            ).text();
        if (JSON.parse(raw).result?.includes("$$EOE")) break;
      } catch (e) {
        if (trial === 2) throw e;
      }
      await new Promise((r) => setTimeout(r, 2000 * (trial + 1)));
    }
    const { result, signature, error } = JSON.parse(raw);
    if (
      error ||
      !["1.2", "1.3"].includes(signature.version) ||
      !result.includes("$$EOE") ||
      !result.includes("(" + id + ")")
    )
      throw Error(error || raw.slice(0, 400));
    const data: number[][] = result
      .split("$$SOE")[1]
      .split("$$EOE")[0]
      .trim()
      .split("\n")
      .map((line: string, i: number) => {
        const fields = line.split(",");
        if (Math.abs((+fields[0] - startJD) * 86400 - i * sample * 60) > 0.01)
          throw Error("Time mismatch " + fields[0]);
        const row = fields.slice(2, 8).map(Number);
        if (row.length !== 6 || !row.every(Number.isFinite))
          throw Error("Invalid state");
        return row;
      });
    if (data.length !== seconds / (sample * 60) + 1)
      throw Error("Truncated series");
    fs.writeFileSync(file, raw);
    const step = sample * 120,
      rows = data.filter((_, i) => i % 2 === 0);
    let max = 0;
    for (let i = 1; i < data.length; i += 2)
      max = Math.max(
        max,
        Math.hypot(
          ...interpolate(rows, (i * step) / 2, step).map(
            (x, j) => x - data[i][j],
          ),
        ),
      );
    if (max > 2) {
      if (sample <= 1) throw Error(name + " interpolation error");
      sample = Math.max(1, Math.floor(sample / 2));
      continue;
    }
    records[id] = { step, rows };
    audit.push({
      id,
      name,
      step,
      maxKm: max,
      heldOut: rows.length - 1,
      url: u.href,
      version: signature.version,
      sha256: createHash("sha256").update(raw).digest("hex"),
    });
    console.log(name, max);
    break;
  }
}
publish("reports/month.json", audit);
const file = "public/cache/month.json";
fs.writeFileSync(file + ".tmp", JSON.stringify({ startJD, seconds, records }));
fs.renameSync(file + ".tmp", file);
