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

test("deep universe · quasars and microwave sky", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Cosmic atlas ↗" }).click();
  await page.getByRole("button", { name: "Quasars", exact: true }).click();
  await expect(page.getByText(/DR16Q · [0-9,]+ quasars/)).toBeVisible({
    timeout: 20000,
  });
  await page.getByLabel("Minimum redshift").fill("4");
  await page.screenshot({ path: "reports/quasars.jpg" });
  await page.getByRole("button", { name: "Microwave sky" }).click();
  const canvas = page.locator(".skyMap canvas");
  await expect(canvas).toBeVisible({ timeout: 15000 });
  await canvas.click();
  await canvas.press("ArrowRight");
  await expect(page.locator(".skyread")).toContainText("µK");
  await page.getByLabel("Central longitude").fill("180");
  await page.getByLabel("Contrast").selectOption("500");
  await expect(page.getByText("+500 µK", { exact: true })).toBeVisible();
  await page.screenshot({ path: "reports/microwave.jpg" });
  await page.keyboard.press("Escape");
  await expect(canvas).toHaveCount(0);
  await expect(page.getByLabel("Minimum redshift")).toHaveValue("4");
});

test("observable universe · light cone to last scattering and back", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Cosmic atlas ↗" }).click();
  await page
    .getByRole("button", { name: "Observable universe", exact: true })
    .click();
  const panel = page.getByRole("dialog", { name: "Observable universe" });
  await expect(panel.getByText("z = 3.00", { exact: true })).toBeVisible();
  const layer = panel.getByLabel(
    "DR16Q quasars by right ascension and comoving radius",
  );
  await expect(layer).toBeVisible();
  await page.screenshot({ path: "reports/horizon.jpg" });
  const pixel = await layer.evaluate((node: HTMLCanvasElement) => {
    const ctx = node.getContext("2d")!,
      data = ctx.getImageData(0, 0, node.width, node.height).data;
    for (let i = 3; i < data.length; i += 4)
      if (data[i] > 0)
        return {
          x: (((i >> 2) % node.width) / node.width) * node.clientWidth,
          y:
            (Math.floor((i >> 2) / node.width) / node.height) *
            node.clientHeight,
        };
    throw Error("Empty quasar projection");
  });
  await layer.click({ position: pixel });
  await expect(panel.getByRole("button", { name: /SDSS J/ })).toBeVisible();
  await panel.getByRole("button", { name: /Hide 39,623/ }).click();
  await expect(layer).toHaveCount(0);
  await panel.getByRole("button", { name: "Last scattering" }).click();
  await expect(panel.getByText(/371,000 years after/)).toBeVisible();
  await panel.getByRole("button", { name: /Explore the microwave/ }).click();
  await expect(page.locator(".skyMap canvas")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel.getByText("z = 1089.92")).toBeVisible();
  await panel.getByRole("button", { name: "Today" }).click();
  await expect(panel.getByText("0 years", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "← Cosmic atlas" }).click();
  await expect(page.getByRole("heading", { name: "Cosmic web" })).toBeVisible();
});
test("deep field · native Hubble grid, measured spectrum and revised redshift", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Cosmic atlas ↗" }).click();
  await page.getByRole("button", { name: "Deep field", exact: true }).click();
  const field = page.getByRole("dialog", { name: "Hubble Ultra Deep Field" });
  await expect(field.getByText("2,221 records")).toBeVisible({
    timeout: 15000,
  });
  await expect(field.locator("h2")).toContainText("#1037");
  await expect(field.locator(".fieldFlux")).toContainText("1600");
  await field.getByRole("button", { name: "Full spectrum" }).click();
  await expect(field.locator(".fieldPlot")).toContainText("3,721 samples");
  await field.getByLabel("Spectrum sample").fill("1206");
  await expect(field.locator(".samples output")).toContainText(
    "6207.50 Å · 200.95 ±",
  );
  await field.getByRole("button", { name: "Zoom to line" }).click();
  await field.getByLabel("Fitted line").selectOption("1");
  await expect(field.locator(".fieldFlux")).toContainText("1127");
  await page.screenshot({ path: "reports/deep-field.jpg" });
  await field.getByRole("button", { name: "Revised redshift" }).click();
  await expect(field.locator("h2")).toContainText("#8213");
  const fixed = async () =>
    Promise.all(
      [".fieldDirection", ".fieldFlux"].map((s) =>
        field.locator(s).innerText(),
      ),
    );
  const measured = await fixed(),
    dist = await field.locator(".fieldValues").innerText();
  await field.getByLabel("Distance solution").selectOption("0");
  await expect(field.locator("h2")).toContainText("6.565839");
  expect(await fixed()).toEqual(measured);
  expect(await field.locator(".fieldValues").innerText()).not.toBe(dist);
  await field.getByRole("button", { name: /Trace light/ }).click();
  const horizon = page.getByRole("dialog", { name: "Observable universe" });
  await expect(horizon.getByText("z = 6.57", { exact: true })).toBeVisible();
  await horizon.getByRole("button", { name: "← Deep field" }).click();
  await expect(field.locator("h2")).toContainText("6.565839");
  await field.getByLabel("Source filter").selectOption("revised");
  await expect(field.getByText("35 records")).toBeVisible();
  await field.getByRole("button", { name: "Distant Lyα" }).click();
  await expect(field.locator("h2")).toContainText("6.635023");
  await field.getByLabel("Zoom", { exact: true }).selectOption("1");
  await field.getByLabel("MUSE footprint").check();
  await expect(field.locator(".fieldImage image")).toHaveCount(2);
  const rect = await field.locator(".fieldImage").boundingBox();
  await page.mouse.click(
    rect!.x + (rect!.width * 2695.637) / 5250,
    rect!.y + (rect!.height * 2410.652) / 5250,
  );
  await expect(field.locator("h2")).toContainText("#1037");
  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
});
