import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json"),
  { chromium } = require("@playwright/test");
const b = await chromium.launch();
try {
  const p = await b.newPage({
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 960 },
  });
  const bad = [];
  await p.route("**/*", (r) => {
    if (new URL(r.request().url()).origin !== "http://127.0.0.1:4173") {
      bad.push(r.request().url());
      return r.abort();
    }
    return r.continue();
  });
  p.on("pageerror", (e) => bad.push(e.message));
  p.setDefaultTimeout(15000);
  await p.goto("http://127.0.0.1:4173/");
  await p.getByText("Cosmic atlas ↗").click();

  await p.getByText("Gravitational lens", { exact: true }).click();
  const box = p.locator(".lensView");
  await box.locator(".lensStamps").waitFor();

  const fs = require("node:fs");
  const info = require(process.cwd() + "/reports/lens.json"),
    d = require(process.cwd() + "/public/cache/" + info.key + ".json");
  const names = new Set(d.rows.map((a) => a.source));
  let seen = 0,
    gaps = 0;
  const webbInfo = require(process.cwd() + "/reports/uncover.json");
  const weights = require(
    process.cwd() + "/public/cache/" + webbInfo.key + ".json",
  ).weights;
  let webbGaps = 0;
  for (const webb of [false, true]) {
    if (webb) {
      await box.getByRole("button", { name: "Webb", exact: true }).click();
      await box.getByRole("button", { name: /UNCOVER v2/ }).click();
    }
    for (const name of names) {
      await box.getByLabel("Lensed source").selectOption(name);
      const group = d.rows.filter((r) => r.source === name);
      const cards = box.locator(".lensStamps button");
      if ((await cards.count()) !== group.length) throw Error(name);
      for (let i = 0; i < group.length; i++) {
        const row = group[i];
        await cards.nth(i).click();
        const txt = await box.locator(".lensReadout").innerText();
        if (
          !txt.includes(row.id) ||
          !txt.includes(row.ra.toFixed(6)) ||
          !txt.includes(row.dec.toFixed(6))
        )
          throw Error(txt);
        if (
          (await box.locator(".lensReadout button").count()) !==
          Number(row.z !== null)
        )
          throw Error("z " + row.id);
        const gap = (webb ? weights[row.id] : row.weights).every((w) => w <= 0);
        if ((await cards.nth(i).locator(".lensGap").count()) !== Number(gap))
          throw Error("weight " + row.id);
        if (gap) {
          if (webb) webbGaps++;
          else gaps++;
        }
        if ((await box.locator(".lensResidual").innerText()).includes("NaN"))
          throw Error("bad value");
        seen++;
      }
    }
  }
  if (bad.length) throw Error(bad.join(","));
  if (names.size !== 50 || seen !== 298 || gaps !== 20 || webbGaps !== 0)
    throw Error("Unexpected catalog coverage");
  const result = {
    catalog: info.key,
    groups: names.size,
    positions: d.rows.length,
    visits: seen,
    webb: webbInfo.key,
    uncoveredHubble: gaps,
    uncoveredWebb: webbGaps,
    externalRequests: bad,
  };
  fs.writeFileSync(
    "reports/lens-browser-check.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(result);
} finally {
  await b.close();
}
