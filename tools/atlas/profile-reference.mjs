import fs from "node:fs";
import { profile } from "../../src/atlas/voidProfile.ts";
function data(name, field) {
  const report = JSON.parse(fs.readFileSync("reports/" + name + ".json"));
  return JSON.parse(fs.readFileSync("public/cache/" + report[field] + ".json"));
}
const catalog = data("vast", "catalog"),
  { rows } = data("tracers", "sha256");
console.log(
  JSON.stringify(
    [
      ["VoidFinder", 4],
      ["VoidFinder", 0],
      ["VIDE", 86],
      ["VIDE", 313],
      ["REVOLVER", 393],
    ].map(([method, index]) => ({
      method,
      index,
      bins: profile(catalog, catalog[method][index], rows),
    })),
  ),
);
