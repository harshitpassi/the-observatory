import { chromium } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  await page.goto("http://127.0.0.1:4173/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Universe in 3D", { exact: true }).click();
  const panel = page.locator(".volumeGrid");
  const canvas = panel.locator("canvas");
  const results = [];
  for (const total of ["346,746", "2,840,782"]) {
    if (results.length)
      await panel.getByLabel("DES volume sample").selectOption("-2");
    await panel
      .locator("small")
      .filter({ hasText: total })
      .waitFor({ timeout: 60000 });
    await panel.getByText(/At 45.*blue is cooler/).waitFor();
    const box = await canvas.boundingBox();
    const x = box.x + box.width * 0.25,
      y = box.y + box.height * 0.5;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 15, y);
    await page.waitForTimeout(350);
    const stats = await canvas.evaluate(async (el) => {
      const context = el.getContext("2d");
      const put = context.putImageData,
        times = [];
      context.putImageData = function (...args) {
        put.apply(this, args);
        times.push(performance.now());
      };
      try {
        const rect = el.getBoundingClientRect();
        const frame = () =>
          new Promise((resolve) => requestAnimationFrame(resolve));
        const begin = performance.now();
        const duration = el
          .closest(".volumeGrid")
          .querySelector("small")
          .textContent.includes("DES DRAG PREVIEW")
          ? 92000
          : 3000;
        while (performance.now() - begin < duration) {
          await frame();
          el.dispatchEvent(
            new PointerEvent("pointermove", {
              bubbles: true,
              pointerId: 1,
              buttons: 1,
              clientX:
                rect.x +
                rect.width *
                  (0.5 + 0.3 * Math.sin((performance.now() - begin) / 1250)),
              clientY: rect.y + rect.height * 0.5,
            }),
          );
        }
        await frame();
        await frame();
      } finally {
        context.putImageData = put;
      }
      const dt = times
        .slice(1)
        .map((v, i) => v - times[i])
        .filter((_, i) => times[i] - times[0] >= 1900)
        .sort((a, b) => a - b);
      if (dt.length < 12) throw Error("Insufficient paints");
      return {
        elapsedSeconds: (times.at(-1) - times[0]) / 1000,
        duringDrag: el.closest(".volumeGrid").querySelector("small")
          .textContent,
        paints: dt.length,
        medianMs: dt[Math.floor(dt.length * 0.5)],
        p95Ms: dt[Math.floor(dt.length * 0.95)],
      };
    });
    await page.mouse.up();
    await page.waitForTimeout(250);
    await panel.locator("small").filter({ hasText: total }).waitFor();
    results.push({ total, ...stats });
  }
  const report = {
    cpu: os.cpus()[0].model,
    chromium: browser.version(),
    method:
      "Headless Chromium, 1440 × 900. Synthetic pointer moves on animation frames during active drag. Intervals between volume canvas pixel writes after warmup, excluding final refinement. Includes scheduling and rendering, excludes screen presentation.",
    results,
  };
  console.log(report);
  fs.writeFileSync(
    "reports/volume-performance.json",
    JSON.stringify(report, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
