import { test, expect } from "@playwright/test";
import fs from "node:fs";
test("chapter", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  const seek = page.getByLabel("Journey time");
  await expect(seek).toBeVisible();
  for (const t of [5, 35, 55, 65]) {
    await seek.evaluate((el, n) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(el, n);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, t);
    await page.waitForTimeout(400);
    await page.screenshot({ path: "reports/" + t + ".jpg", quality: 90 });
  }
  await page.keyboard.press("Enter");
  await page.mouse.move(720, 430);
  await page.mouse.down();
  await page.mouse.move(860, 470, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByText("▶ Play")).toBeVisible();
  await page.screenshot({ path: "reports/takeover.jpg" });
  await page.keyboard.press("i");
  await expect(page.locator("aside")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.getByText(/Surface model/)).toBeVisible();
  if (process.env.BENCH) {
    await page.keyboard.press("j");
    const result = await page.evaluate(async () => {
      const dt: number[] = [];
      let last = performance.now(),
        start = last;
      while (last - start < 90000) {
        const now = await new Promise<number>((r) => requestAnimationFrame(r));
        if (now - start > 2000) dt.push(now - last);
        last = now;
        if (now - start > 60000 && now - start < 60100)
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "l" }));
      }
      return {
        p95: dt.sort((a, b) => a - b)[Math.floor(dt.length * 0.95)],
        frames: dt.length,
        userAgent: navigator.userAgent,
      };
    });
    fs.writeFileSync("reports/benchmark.json", JSON.stringify(result));
  }
  expect(
    errors.filter((x) => !x.includes("favicon") && !x.includes("404")),
  ).toEqual([]);
});
