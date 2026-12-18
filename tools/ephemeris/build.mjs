import fs from "node:fs";
import { createHash } from "node:crypto";
const states = {};
for (const id of [10, 399, 301, 599, 502]) {
  const q = new URLSearchParams({
    format: "json",
    COMMAND: String(id),
    CENTER: "'@0'",
    EPHEM_TYPE: "VECTORS",
    REF_PLANE: "FRAME",
    REF_SYSTEM: "ICRF",
    VEC_CORR: "NONE",
    OUT_UNITS: "KM-S",
    VEC_TABLE: "2",
    CSV_FORMAT: "YES",
    START_TIME: "'2023-12-29 00:00'",
    STOP_TIME: "'2024-01-05 00:00'",
    STEP_SIZE: "'10 m'",
    OBJ_DATA: "NO",
  });
  const url = "https://ssd.jpl.nasa.gov/api/horizons.api?" + q;
  const file = "public/cache/" + createHash("sha256").update(url).digest("hex");
  const raw = fs.existsSync(file)
    ? fs.readFileSync(file, "utf8")
    : await (await fetch(url, { signal: AbortSignal.timeout(60000) })).text();
  const { signature, result, error } = JSON.parse(raw);
  console.log(signature, result?.includes("$$EOE"));
  if (
    error ||
    !["1.2", "1.3"].includes(signature?.version) ||
    !result.includes("$$EOE")
  )
    throw Error(error || raw.slice(0, 500));
  const rows = result
    .split("$$SOE")[1]
    .split("$$EOE")[0]
    .trim()
    .split("\n")
    .map((s) => s.split(",").slice(2, 8).map(Number));
  if (
    rows.length !== 1009 ||
    rows.some((r) => r.length !== 6 || !r.every(Number.isFinite))
  )
    throw Error("invalid vectors");
  fs.writeFileSync(file, raw);
  states[id] = { url, rows, source: result.split("$$SOE")[0] };
  console.log(id, rows[432]);
}
fs.writeFileSync("data/curated/states.json", JSON.stringify(states));
