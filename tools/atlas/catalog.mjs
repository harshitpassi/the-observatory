import fs from "node:fs";
import { createHash } from "node:crypto";
const dir = "public/cache/";
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(".originals", { recursive: true });
const specs = {
  deep: [
    "VII/250/2dfgrs",
    "SeqNum,RAJ2000,DEJ2000,z,q_z",
    "&q_z=%3E%3D3&z=0.08..0.30",
    155000,
    "2dFGRS Team 1998–2003, best observations",
  ],
  hip: [
    "I/239/hip_main",
    "HIP,RAICRS,DEICRS,Plx,Vmag",
    "&Plx=%3E10",
    22000,
    "ESA 1997 Hipparcos, J1991.25",
  ],
  group: [
    "J/AJ/144/4/catalog",
    "Name,RAJ2000,DEJ2000,D",
    "",
    90,
    "McConnachie 2012, AJ 144, 4",
  ],
  galaxies: [
    "J/ApJS/199/26/table3",
    "ID,RAJ2000,DEJ2000,cz,Kcmag",
    "",
    42000,
    "Huchra et al. 2012, ApJS 199, 26",
  ],
};
const hash = (data) => createHash("sha256").update(data).digest("hex");
const angle = (s) => {
  const [a, b, c] = s.split(/ +/).map(Number);
  return (s.startsWith("-") ? -1 : 1) * (Math.abs(a) + b / 60 + c / 3600);
};
const atlas = {},
  ledger = {};
for (const [id, [cat, columns, query, min, credit]] of Object.entries(specs)) {
  const url =
    "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=" +
    encodeURIComponent(cat) +
    "&-out=" +
    columns +
    query +
    "&-out.max=unlimited";
  const local = ".originals/" + id + ".tsv";
  let text;
  if (fs.existsSync(local) && !process.argv.includes("--refresh"))
    text = fs.readFileSync(local, "utf8");
  else {
    const r = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(90000),
    });
    if (!r.ok) throw Error("VizieR HTTP " + r.status);
    text = await r.text();
  }
  if (
    !text.includes(columns.split(",").join("\t")) ||
    !text.includes("#Name: " + cat)
  )
    throw Error("Unexpected schema " + id);
  const rows = text
    .split("\n")
    .filter((x) => x && !x.startsWith("#"))
    .slice(3);
  const data = [];
  for (const line of rows) {
    const fields = line.split("\t").map((x) => x.trim());
    if (fields.some((x) => !x) || fields.length !== columns.split(",").length)
      continue;
    const [name, a, b, d, mag] = fields;
    const ra = ["deep", "group"].includes(id) ? 15 * angle(a) : Number(a),
      dec = ["deep", "group"].includes(id) ? angle(b) : Number(b);
    if (
      !Number.isFinite(ra + dec + Number(d) + Number(mag ?? 0)) ||
      ra < 0 ||
      ra >= 360 ||
      Math.abs(dec) > 90
    )
      throw Error("Coordinate error " + line);
    if ((id === "galaxies" && Number(d) < 1000) || Number(d) <= 0) continue;
    if (id === "deep" && (+d < 0.08 || +d > 0.3 || +mag < 3))
      throw Error("Invalid redshift or quality");
    data.push([name, ra, dec, Number(d), Number(mag ?? 0)]);
  }
  if (data.length < min) throw Error("Incomplete catalog " + id);
  fs.writeFileSync(local + ".tmp", text);
  fs.renameSync(local + ".tmp", local);
  const source = {
    url,
    credit,
    count: data.length,
    sourceSha256: hash(text),
    rowsSha256: hash(JSON.stringify(data)),
    selected:
      id === "deep"
        ? "0.08 ≤ z ≤ 0.30, best redshift quality ≥ 3"
        : id === "hip"
          ? "Parallax > 10 mas, complete coordinates and V magnitude"
          : id === "group"
            ? "Published positive heliocentric distance"
            : "Barycentric cz >= 1000 km/s, complete positions and corrected K magnitude",
  };
  ledger[id] = source;
  atlas[id] = { ...source, data };
  console.log(id, source.count);
}
const file = dir + "atlas.json";
fs.writeFileSync(file + ".tmp", JSON.stringify(atlas));
if (fs.existsSync(file)) fs.copyFileSync(file, file + ".previous");
fs.renameSync(file + ".tmp", file);
fs.writeFileSync("reports/atlas.json", JSON.stringify(ledger, null, 2));
