import { chromium } from "@playwright/test";
import fs from "node:fs";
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
  const evidence = [];
  const requireText = async (locator, pattern) => {
    const text = await locator.innerText();
    if (!pattern.test(text)) throw Error(text.slice(0, 100));
    return text;
  };
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height });
    await p.goto("http://127.0.0.1:4173/");
    await p.getByText("Cosmic atlas ↗").click();
    await p.getByText("Universe in 3D", { exact: true }).click();
    const panel = p.locator(".volumeGrid");
    await panel.getByText("100,000", { exact: true }).waitFor();
    await panel.getByText("Farthest JADES observation").click();
    await panel.getByText(/Same sky direction/).waitFor();
    const record = await requireText(panel.locator(".volumeRead"), /13\.20000/);
    await panel.getByText("Compare this direction ↗").click();
    const sky = p.locator(".microwave"),
      reading = sky.locator(".paired .skyread");
    await reading.scrollIntoViewIfNeeded();
    const pair = await requireText(reading, /WMAP|Excluded by shared mask/);
    await p.screenshot({ path: "reports/survey-sky-" + width + ".jpg" });
    await sky.getByText("← Observable universe").click();
    await panel.getByText("Follow this light ↗").click();
    await p.getByText(/Use JADES DR4 .*13\.2/).waitFor();
    await p.getByText("3D surveys", { exact: true }).click();
    if ((await panel.locator(".volumeRead").innerText()) !== record)
      throw Error("Selection changed");
    const overflow = await p
      .locator(".horizon")
      .evaluate((n) => n.scrollWidth - n.clientWidth);
    if (overflow) throw Error("Horizontal overflow");
    evidence.push({ width, height, pair, record, overflow });
  }
  if (bad.length) throw Error(bad.join(","));
  fs.writeFileSync(
    "reports/survey-journey.json",
    JSON.stringify(
      { externalRequests: bad, reducedMotion: true, evidence },
      null,
      2,
    ) + "\n",
  );
  console.log(evidence.map((e) => e.pair));
} finally {
  await b.close();
}
