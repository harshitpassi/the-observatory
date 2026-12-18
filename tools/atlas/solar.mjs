import fs from "node:fs";
import { createHash } from "node:crypto";
const names = {
  10: "Sun",
  199: "Mercury",
  299: "Venus",
  301: "Moon",
  399: "Earth",
  499: "Mars",
  501: "Io",
  502: "Europa",
  503: "Ganymede",
  504: "Callisto",
  599: "Jupiter",
  602: "Enceladus",
  606: "Titan",
  699: "Saturn",
  799: "Uranus",
  899: "Neptune",
  901: "Charon",
  999: "Pluto",
};
const states = JSON.parse(fs.readFileSync("data/curated/states.json"));
const chapter = JSON.parse(fs.readFileSync("data/curated/chapter.json"));
const result = [];
for (const [id, name] of Object.entries(names)) {
  let row = states[id]?.rows[chapter.index],
    url = states[id]?.url;
  if (!row) {
    const u = new URL(states["10"].url);
    u.searchParams.set("COMMAND", id);
    u.searchParams.set("START_TIME", "'2024-01-02 23:20'");
    u.searchParams.set("STOP_TIME", "'2024-01-02 23:30'");
    url = u.href;
    const cache =
      "public/cache/" + createHash("sha256").update(url).digest("hex");
    const raw = fs.existsSync(cache)
      ? fs.readFileSync(cache, "utf8")
      : await (await fetch(url, { signal: AbortSignal.timeout(40000) })).text();
    const { result: r, signature, error } = JSON.parse(raw);
    if (
      error ||
      !["1.2", "1.3"].includes(signature.version) ||
      !r.includes("$$EOE") ||
      !r.includes("(" + id + ")")
    )
      throw Error(error || raw.slice(0, 500));
    const first = r.split("$$SOE")[1].trim().split("\n")[0].split(",");
    if (Math.abs((Number(first[0]) - 2451545) * 86400 - chapter.et) > 0.01)
      throw Error("Epoch mismatch");
    row = first.slice(2, 8).map(Number);
    if (!row.every(Number.isFinite) || row.length !== 6) throw Error(name);
    fs.writeFileSync(cache, raw);
  }
  result.push({
    name,
    id: Number(id),
    url,
    km: row.slice(0, 3).map((x, i) => x - states[10].rows[chapter.index][i]),
  });
  console.log(name);
}
fs.writeFileSync("data/curated/solar.json", JSON.stringify(result, null, 2));
