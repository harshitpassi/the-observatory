import { test, expect } from "@playwright/test";
import fs from "node:fs";
test("chapter", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
  await page.goto("/");
  await page
    .locator("section img")
    .evaluate((el) => (el as HTMLImageElement).decode());
  const seek = page.getByLabel("Journey time");
  await expect(seek).toBeVisible();
  for (const t of [5, 16, 35, 41, 55, 65]) {
    await seek.evaluate((el, n) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(el, n);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, t);
    if (t === 35)
      await expect(page.getByText(/Hubble OPAL · 5–6/)).toBeVisible();
    if (t === 41) await expect(page.locator(".moonLabel")).toBeVisible();
    if (t === 55)
      await expect(page.getByText(/Jupiter spans 12.31/)).toBeVisible();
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
  await expect(page.locator("html")).toHaveAttribute("data-shortcuts", "ready");
  await page.keyboard.press("2");
  await expect(page.getByText("Observations", { exact: true })).toBeVisible();
  const compare = page.getByRole("button", { name: "Compare side by side" });
  await expect(compare).toBeVisible();
  await compare.click();
  await expect(page.locator(".pane")).toHaveCount(2);
  await page
    .locator(".pane img")
    .evaluateAll((imgs) =>
      Promise.all(imgs.map((x) => (x as HTMLImageElement).decode())),
    );
  await page.screenshot({ path: "reports/observations.jpg" });
  await page.keyboard.press("Escape");
  await page.getByLabel("Longitude").fill("-180");
  await expect(page.getByText("Jupiter is below the horizon.")).toBeVisible();
  await page.getByLabel("Longitude").fill("-76");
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
test("atlas · solar system to the cosmic web", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Cosmic atlas ↗" }).click();
  await expect(
    page.getByRole("button", { name: "Andromeda", exact: true }),
  ).toBeVisible({ timeout: 15000 });
  for (const name of [
    "Solar system",
    "Nearby stars",
    "Milky Way",
    "Local Group",
    "Cosmic web",
    "Supervoids",
    "Shapley supercluster",
    "Eridanus supervoid",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForTimeout(200);
    await page.screenshot({
      path: "reports/atlas-" + name.toLowerCase().replaceAll(" ", "-") + ".jpg",
    });
  }
  await expect(page.locator(".atlas h1")).toHaveText("Eridanus");
  await page.getByLabel("Slice depth").fill("0.4");
  await page.getByRole("button", { name: "Search /" }).click();
  await page.getByLabel("Search destinations").fill("Bootes");
  await page.getByLabel("Search destinations").press("Enter");
  await expect(page.locator(".atlas h1")).toHaveText("Boötes Void");
  await page.keyboard.press("Escape");
  await expect(page.locator(".atlas")).toHaveCount(0);
});
