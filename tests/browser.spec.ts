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

test("JWST · NIRSpec repeats, uncertain redshifts and the early universe", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Cosmic atlas ↗" }).click();
  await page.getByRole("button", { name: "Deep field", exact: true }).click();
  await page.getByRole("button", { name: "JWST · infrared" }).click();
  const panel = page.locator(".jades");
  await expect(panel.locator("h2")).toContainText("20128771", {
    timeout: 15000,
  });
  await expect(
    panel.getByLabel("NIRSpec observation").locator("option"),
  ).toHaveCount(61);
  await expect(panel.locator(".fieldValues")).toContainText("320 Myr");
  await panel.getByLabel("Prism wavelength sample").fill("250");
  await expect(panel.locator(".samples output")).toContainText(
    "2.7863 µm · 0.224 ± 0.0907",
  );
  await panel.getByRole("button", { name: /deephst · 17400/ }).click();
  await expect(panel.locator("h2")).toContainText("17400");
  await expect(panel.getByText(/NIRCam DR3 #128771/)).toBeVisible();
  await panel
    .getByRole("button", { name: "Trace light through time ↗" })
    .click();
  await expect(page.getByText("z = 13.20", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel.locator("h2")).toContainText("17400");
  await panel.getByLabel("JADES target filter").selectOption("unknown");
  await expect(panel.locator(".fieldValues")).toHaveCount(0);
  await expect(panel.getByText(/No usable positive redshift/)).toBeVisible();
  await panel.getByLabel("JADES target filter").selectOption("tentative");
  await expect(panel.getByText(/treat distance as a hypothesis/)).toBeVisible();
  await panel.getByRole("button", { name: "z 9.69 oxygen" }).click();
  await expect(panel.locator(".lineList")).toContainText("O3_5007");
  await page.screenshot({ path: "reports/jades-oxygen.jpg" });
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});
test("cosmic timeline · opacity, light propagation and present-day arrival", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page
    .getByRole("button", { name: "Observable universe", exact: true })
    .click();
  await page.getByText("Cosmic timeline", { exact: true }).click();
  await page.getByRole("button", { name: /First nuclei/ }).click();
  await expect(page.getByText(/no clear path/)).toBeVisible();
  await expect(page.getByLabel("Photon journey")).toHaveCount(0);
  await page.getByText("Start at last scattering").click();
  await expect(page.getByLabel("Time axis")).toHaveValue("log");
  await page.getByText("View WMAP ↗").click();
  await expect(page.locator(".skyMap canvas")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Early galaxies/ }).click();
  await expect(page.locator(".timeNumbers")).toContainText("320.2 Myr");
  await page.getByText("Play light path").click();
  await expect(page.getByLabel("Photon journey")).not.toHaveValue("0");
  await page.getByText("Arrive today").click();
  await expect(page.locator(".timeNumbers")).toContainText("0.000 Gly");
  await expect(page.locator(".timeNumbers")).toContainText("14.200×");
  await page.getByText("Horizon map").click();
  await expect(page.getByText("z = 13.20", { exact: true })).toBeVisible();
});
test("void catalogs · mask, boundary exclusion and definitions", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByRole("button", { name: "Void catalogs" }).click();
  const panel = page.getByRole("dialog", { name: "Void catalogs" });
  await expect(panel.getByText("VoidFinder #4", { exact: true })).toBeVisible();
  await expect(panel.getByLabel("Void record").locator("option")).toHaveCount(
    1163,
  );
  await panel.locator("canvas").click({ position: { x: 3, y: 3 } });
  await expect(panel.getByText(/coverage unknown/)).toBeVisible();
  await panel.getByLabel(/Include boundary/).uncheck();
  await expect(panel.getByLabel("Void record").locator("option")).toHaveCount(
    805,
  );
  await panel.getByRole("button", { name: /VIDE/ }).click();
  await expect(panel.getByLabel("Void record").locator("option")).toHaveCount(
    297,
  );
  await expect(panel.getByText(/equal-volume spheres/)).toBeVisible();
  await panel.getByRole("button", { name: /REVOLVER/ }).click();
  await expect(panel.getByLabel("Void record").locator("option")).toHaveCount(
    302,
  );
  await panel.getByLabel("Void slice Z").fill("180");
  await expect(panel.getByLabel("Void slice Z")).toHaveValue("180");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});
test("Hubble and Webb · common grid and instrument comparison", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Cosmic atlas ↗" }).click();
  await page.getByRole("button", { name: "Deep field", exact: true }).click();
  await page.getByRole("button", { name: "JWST · infrared" }).click();
  const panel = page.locator(".jades");
  await expect(panel.locator(".brightness")).toContainText("F444W", {
    timeout: 18000,
  });
  const view = panel.locator(".fieldImage");
  const initial = await view.getAttribute("viewBox");
  const direction = await panel.locator(".fieldDirection").innerText();
  await panel.getByRole("button", { name: "Compare", exact: true }).click();
  await panel.getByLabel("Image split").fill("63");
  await expect(view.locator("image")).toHaveCount(3);
  await expect(view.locator("image").first()).toHaveAttribute(
    "transform",
    /translate/,
  );
  await panel.getByLabel("Align peaks").uncheck();
  await expect(view.locator("image").first()).not.toHaveAttribute(
    "transform",
    /translate/,
  );
  await panel.getByLabel("Align peaks").check();
  await expect(view).toHaveAttribute("viewBox", initial!);
  await expect(panel.locator(".fieldDirection")).toHaveText(direction);
  await panel.getByRole("button", { name: "Hubble", exact: true }).click();
  await expect(view.locator("image")).toHaveCount(1);
  await panel.getByRole("button", { name: "Webb", exact: true }).click();
  await expect(view.locator("image")).toHaveCount(2);
  await expect(view).toHaveAttribute("viewBox", initial!);
  await page.getByRole("button", { name: "MUSE · optical" }).click();
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await page
    .getByRole("dialog", { name: "Hubble Ultra Deep Field" })
    .getByRole("button", { name: "Compare", exact: true })
    .click();
  await expect(page.locator(".fieldImage image")).toHaveCount(3, {
    timeout: 15000,
  });
  await expect(page.locator(".fieldRead h2")).toContainText("#1037");
});

test("Planck · confidence masks, native IQU, measured peaks and residuals", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByRole("button", { name: "Microwave sky" }).click();
  const sky = page.locator(".microwave"),
    read = sky.locator(".skyread"),
    map = sky.locator("canvas");
  const button = (name: string) =>
    sky.getByRole("button", { name, exact: true });
  await button("Planck · ΔT").click();
  await expect(read).toContainText("Masked");
  await button("Confidence mask").click();
  await expect(button("Confidence mask")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await map.focus();
  await page.keyboard.down("ArrowUp");
  for (let i = 1; i < 24; i++) await page.keyboard.press("ArrowUp");
  await page.keyboard.up("ArrowUp");
  await expect(read).toContainText("Accepted");
  await button("Confidence mask").click();
  await button("Inspect 10° field").click();
  await expect(read).toContainText("ΔT -100.82 µK");
  await button("Planck · Q").click();
  await expect(read).toContainText("Q -8.86 µK");
  await button("Planck · U").click();
  await expect(read).toContainText("U 16.95 µK");
  await expect(read).toContainText("20771023");
  await button("← Whole sky").click();
  await expect(read).toContainText("1298188");
  await button("Angular power").click();
  await expect(read).toContainText("5,793.4");
  await button("Cross-correlation · TE").click();
  await sky.getByLabel("Subtract fit").check();
  await expect(read).toContainText("Δ 0.612");
  await button("Polarization · EE").click();
  await sky.getByLabel("Planck multipole bin").fill("65");
  await expect(read).toContainText("1988.0");
  await button("WMAP · ΔT").click();
  await expect(map).toBeVisible();
});

test("Matched missions · common beam, masked residuals and cross-power", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByRole("button", { name: "Microwave sky" }).click();
  const sky = page.locator(".microwave"),
    read = sky.locator(".skyread");
  const button = (name: string) =>
    sky.getByRole("button", { name, exact: true });
  await button("Compare missions").click();
  await expect(read).toContainText("Excluded by shared mask");
  await sky.getByLabel("Mission split").fill("38");
  await sky.getByLabel("Latitude", { exact: false }).fill("35.04297");
  await button("Go to direction").click();
  await expect(read).toContainText("Planck -30.09");
  await expect(read).toContainText("WMAP -27.68");
  await button("Planck − WMAP").click();
  await expect(read).toContainText("Δ -2.40 µK");
  await button("Shared mask").click();
  await expect(read).toContainText("35.04°");
  await button("Cross-power").click();
  await sky.getByLabel("Shared sky multipole").fill("8");
  await expect(read).toContainText("Cross 332.32");
  await expect(read).toContainText("Model 474.73");
  await button("WMAP · ΔT").click();
  await expect(read).toContainText("35.043°");
});

test("WMAP bands · observed sky, MEM foregrounds and MCMC flags", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByRole("button", { name: "Microwave sky" }).click();
  const sky = page.locator(".microwave"),
    panel = sky.locator(".bandPanel");
  const button = (name: string) =>
    sky.getByRole("button", { name, exact: true });
  await button("Frequencies").click();
  await expect(panel).toContainText("131,636.32");
  await expect(panel).toContainText("Map color clipped");
  await sky.getByLabel("Display range").selectOption("2");
  await expect(panel).not.toContainText("Map color clipped");
  await button("W · 94 GHz").click();
  await expect(panel).toContainText("12,183.22");
  await button("Foregrounds").click();
  await button("Thermal dust").click();
  await expect(panel).toContainText("5,550.81");
  await expect(panel).toContainText("µK antenna");
  await button("Free-free").click();
  await expect(panel).toContainText("75,486.89");
  await button("Spinning dust").click();
  await expect(panel).toContainText("Fitted peak · 19.05 GHz");
  await button("Fit uncertainty").click();
  await expect(panel).toContainText("271.87 ± 57.90");
  await panel.locator(".spectrumRow").first().click();
  await expect(panel).toContainText("Excluded · chain flag 1");
  await button("Chain mean").click();
  await expect(panel).toContainText("Excluded · chain flag 1");
  await sky.getByLabel("WMAP frequency map").focus();
  for (let i = 0; i < 24; i++) await page.keyboard.press("ArrowUp");
  await expect(panel).toContainText("-24.72 ± 6.76");
  await button("Observed sky").click();
  await expect(panel).toContainText("637.45");
  await expect(panel).toContainText("27.78°");
});

test("Eridanus · Cold Spot aperture means and opposite field match Astropy", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Eridanus supervoid", { exact: true }).click();
  await page.getByText("Inspect Cold Spot ↗").click();
  const sky = page.locator(".microwave"),
    read = sky.locator(".skyread");
  await expect(read).toContainText("Planck -89.06");
  await expect(read).toContainText("WMAP -90.14");
  await expect(sky.getByText(/365 of 373 pixel centers/)).toBeVisible();
  await sky.getByLabel("Aperture radius").fill("15");
  await expect(read).toContainText("Planck -3.58");
  await expect(read).toContainText("WMAP -5.81");
  await sky.getByText("Opposite direction", { exact: true }).click();
  await expect(read).toContainText("Planck 15.94");
  await expect(read).toContainText("WMAP 16.10");
  await sky.getByText("Locate on whole sky ↗").click();
  await expect(read).toContainText("29.00° · b 57.00°");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Inspect Cold Spot ↗")).toBeVisible();
});

test("Clusters · X-ray and SZ associations, ambiguous IDs and 3D redshift gate", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Shapley supercluster", { exact: true }).click();
  await page.getByText("Compare cluster measurements ↗").click();
  const box = page.locator(".clusterBrowser"),
    input = box.getByLabel("Find a cluster"),
    items = box.getByLabel("Cluster entry").locator("option");
  await expect(items).toHaveCount(2846);
  await expect(box.locator(".clusterCard h2")).toHaveText("A3558");
  await expect(box.locator(".clusterOffset")).toContainText("0.63′");
  await box.getByText("Compare masses").click();
  await expect(items).toHaveCount(551);
  await box.getByLabel("Minimum SZ signal to noise").selectOption("10");
  await expect(items).toHaveCount(145);
  await box.getByLabel("Minimum SZ signal to noise").selectOption("0");
  await box.getByLabel("Maximum cluster redshift").selectOption("0.1");
  await expect(items).toHaveCount(201);
  await box.getByLabel("Maximum cluster redshift").selectOption("0");
  await input.fill("J1248.7-4118");
  await expect(items).toHaveCount(2);
  await input.fill("Coma");
  await expect(box.locator(".xCluster")).toContainText("4.2846");
  await expect(box.locator(".szCluster")).toContainText("7.165");
  await box.getByText("View X-ray position in 3D ↗").click();
  await expect(page.locator(".atlasTop h1")).toHaveText("MCXC J1259.7+2756");
  await page.getByText("Compare cluster measurements ↗").click();
  await box.getByText("View SZ position in 3D ↗").click();
  await expect(page.locator(".atlasTop h1")).toHaveText("PSZ2 G057.80+88.00");
  await page.getByText("Compare cluster measurements ↗").click();
  await box.getByLabel("Cluster selection").selectOption("5");
  await expect(items).toHaveCount(10);
  await input.fill("J0330.0-5235");
  await expect(box.locator(".depthWarning")).toContainText("0.3776");
  await input.fill("");
  await box.getByLabel("Cluster selection").selectOption("4");
  await expect(items).toHaveCount(559);
  await expect(box.locator(".szCluster")).toContainText("No redshift");
  await expect(box.getByText(/position in 3D/)).toHaveCount(0);
  await box.getByText("← Cosmic atlas").click();
  await page.getByText("Hide clusters").click();
  await expect(page.getByText("Hide clusters")).toHaveCount(0);
});

test("Shapley · redshift slices and synchronized ROSAT and Planck samples", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Galaxy clusters", { exact: true }).click();
  const box = page.locator(".clusterBrowser"),
    read = box.locator(".volumeRead");
  await box.getByText("Neighborhood", { exact: true }).click();
  await expect(read).toContainText("22 X-ray · 7 SZ");
  await box
    .getByRole("combobox", { name: "Radius", exact: true })
    .selectOption("15");
  await expect(read).toContainText("6 X-ray · 2 SZ");
  await box.getByText("View along depth").click();
  await expect(read).toContainText("Tilt 90°");
  await box.getByLabel("Slice thickness").fill("10");
  await expect(read).toContainText("Slice thickness 3.0 Mpc");
  await box.getByLabel("Slice thickness").fill("100");
  await box.getByLabel("Nearby detection").selectOption("J1329.7-3136");
  await expect(read).toContainText("3.63 Mpc from origin");
  await box.getByText("Center on detection").click();
  await expect(read).toContainText("0.00 Mpc from origin");
  await box.getByText("Reset", { exact: true }).click();
  await box.getByText("Survey images", { exact: true }).click();
  const values = box.locator(".fieldPair output");
  await expect(values.first()).toHaveText("0.02595 counts/s");
  await expect(values.last()).toHaveText("36.739 × 10⁻⁶ y");
  await expect(box.locator(".clusterKey")).toContainText("13529714");
  await box.getByText("NILC", { exact: true }).click();
  await expect(values.last()).toHaveText("36.614 × 10⁻⁶ y");
  await box.getByText("Exposure", { exact: true }).click();
  await expect(values.first()).toHaveText(/^[1-9]\d*\.\d s$/);
  await box.getByLabel("Field width").selectOption("10");
  await expect(values.last()).toHaveText("36.614 × 10⁻⁶ y");
  await box.locator(".fieldPair canvas").first().press("ArrowUp");
  await expect(box.locator(".clusterKey")).not.toContainText("13529714");
  await box.getByText("Recenter cursor").click();
  await expect(box.locator(".clusterKey")).toContainText("13529714");
  await box.getByLabel("Cluster selection").selectOption("4");
  await expect(values.last()).toHaveText("Masked or no exposure");
  await box.getByText("Neighborhood", { exact: true }).click();
  await expect(box).toContainText("no catalog redshift");
});

test("Void profiles · survey volume, nested galaxy zones and boundary stacks", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByRole("button", { name: "Void catalogs" }).click();
  const panel = page.locator(".voids"),
    read = panel.locator(".shellResult");
  await panel.getByText("Explore galaxy density").click();
  await expect(read).toContainText("191 galaxies · 100.0% covered");
  await panel.getByLabel("Density shell").fill("0");
  await expect(read).toContainText("3 galaxies");
  await panel.getByLabel("Density shell").fill("3");
  await panel.getByText("Stack 1,163 centers").click();
  await expect(read).toContainText(
    "72,405 galaxy–center pairs · 96.0% covered",
  );
  await expect(panel.getByText(/Corrected 0.82/)).toBeVisible();
  await panel.getByLabel(/Include boundary/).uncheck();
  await expect(panel.getByText("Stack 805 centers")).toBeVisible();
  const search = panel.getByLabel("NASA-Sloan Atlas ID");
  await search.fill("93");
  await panel.getByText("Locate galaxy").click();
  await expect(panel.getByText(/Zone 283 ·/)).toContainText(
    "Inside VoidFinder mask",
  );
  await panel.getByText("Largest VIDE · row 314 ↗").click();
  await expect(panel.getByLabel("Void record")).toHaveValue("314");
  await expect(panel.getByLabel(/Include boundary/)).toBeChecked();
  await panel.getByText("Smallest VIDE · row 87 ↗").click();
  await panel.getByText("Selected void", { exact: true }).click();
  await expect(read).toContainText("7 galaxies");
  await search.fill("599182");
  await panel.getByText("Locate galaxy").click();
  await expect(panel.getByText(/Zone 1036 ·/)).toContainText(
    "Outside VoidFinder mask",
  );
  await search.fill("16");
  await panel.getByText("Locate galaxy").click();
  await panel.getByText("REVOLVER · row 394 ↗").click();
  await expect(read).toContainText("189 galaxies");
  await panel.getByLabel("Galaxy slab thickness").fill("2");
  await panel.getByText("Hide galaxy density").click();
  await expect(read).toHaveCount(0);
});

test("Boötes and Eridanus · rotation, smoothing, paired profiles and radial coverage", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByRole("button", { name: "Boötes Void", exact: true }).click();
  await page.getByText("Check SDSS coverage ↗").click();
  const box = page.locator(".densityMap"),
    out = box.locator("output"),
    sphere = box.locator(".sphereRead");
  await expect(out).toHaveText("0.20 × survey mean");
  await expect(sphere).toContainText("246 galaxies · 874.1 expected");
  await box.getByText("Random control", { exact: true }).click();
  await expect(out).toHaveText("0.93 × survey mean");
  await box.getByText("Corrected", { exact: true }).click();
  await box.getByLabel("Density tilt").fill("45");
  await expect(out).toHaveText("0.18 × survey mean");
  await box.getByText("Recenter", { exact: true }).click();
  await box.getByLabel("Smoothing σ").selectOption("16");
  await expect(out).toHaveText("0.36 × survey mean");
  await expect(sphere).toContainText("246 galaxies");
  await box.locator("canvas").click({ position: { x: 14, y: 540 } });
  await expect(out).toContainText("density unknown");
  await box.getByText("Compare radial profiles").click();
  await expect(box.locator(".fitResult").first()).toContainText("175 galaxies");
  await box.getByLabel("Comparison shell").fill("0");
  await expect(box.locator(".fitResult").first()).toContainText("4 galaxies");
  await box.getByText("VIDE row 14", { exact: true }).click();
  await expect(box.locator(".fitResult").last()).toContainText("VIDE row 14");
  await box.getByText("Return to density map").click();
  await box.getByRole("button", { name: "Eridanus", exact: true }).click();
  await expect(box.locator(".surveyGap")).toContainText("71.8 h⁻¹ Mpc");
  await box.getByLabel("Eridanus radius").fill("270");
  await box.getByLabel("Eridanus redshift").fill("19");
  await expect(box.locator(".surveyGap")).toContainText(
    "Radial overlap · 59.1 h⁻¹ Mpc",
  );
  await expect(box.locator(".surveyGap")).toContainText("29.8°");
  await expect(box.locator("canvas")).toHaveCount(0);
  await box.getByRole("button", { name: "Boötes Void", exact: true }).click();
  await box.getByText(/VoidFinder #13 ·/).click();
  await expect(page.getByLabel("Void record")).toHaveValue("13");
  await page.getByText("Rotate density map ↗").click();
  await expect(box.locator("h2")).toHaveText("VoidFinder #13");
  await expect(box.locator(".densityImage")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await box.getByText("← Catalog slices").click();
  await expect(page.getByLabel("Void record")).toHaveValue("13");
});

test("DES galaxy atlas · full photo-z slices, individual error and survey overlay", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("DES galaxies", { exact: true }).click();
  const controls = page.locator(".desStrip"),
    list = page.getByLabel("DES 3D slice");
  await expect(controls).toContainText("100,000 loaded");
  await expect(list.locator("option")).toHaveCount(31);
  await list.selectOption("0");
  await expect(controls).toContainText("20,239 loaded");
  await page.mouse.click(899, 428);
  await expect(page.locator(".atlasTop h1")).toHaveText("DES 363359377");
  await expect(page.locator(".atlasInfo")).toContainText("0.17358 ± 0.00672");
  await page.getByText("Center galaxy ↗").click();
  await expect(page.locator(".atlasInfo")).toContainText("713.5 Mpc comoving");
  await list.selectOption("19");
  await list.selectOption("29");
  await expect(controls).toContainText("104,800 loaded");
  await page.getByText("Overlay surveys").click();
  await expect(page.getByText("DES only", { exact: true })).toBeVisible();
  await page.getByText("Hide DES").click();
  await expect(controls).toHaveCount(0);
});

test("Direct DES ID lookup across the full survey", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Search /", { exact: true }).click();
  const input = page.getByLabel("Search destinations");
  await input.fill("DES 9999999999");
  await input.press("Enter");
  await expect(page.locator(".atlasPanel")).toContainText("ID absent");
  await input.fill("DES 363359377");
  await input.press("Enter");
  await expect(page.locator(".atlasTop h1")).toHaveText("DES 363359377");
  await expect(page.getByLabel("DES 3D slice")).toHaveValue("0");
  await expect(page.locator(".desStrip")).toContainText("20,239 loaded");
});

test("Eridanus · DES mask, galaxy controls, matched microwave sky and 3D navigation", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Eridanus supervoid", { exact: true }).click();
  await page.getByText("DES sightline ↗").click();
  const dialog = page.getByRole("dialog", { name: "Dark Energy Survey" });
  await expect(dialog.locator(".desStats output")).toHaveText("0.747");
  await expect(dialog).toContainText("67.88 deg² effective aperture");
  await expect(dialog).toContainText("Planck -124.4 µK · WMAP -123.9 µK");
  await expect(dialog.locator("tbody tr")).toHaveCount(12);
  await dialog.getByText("Compare individual fields").click();
  await expect(dialog.locator("tbody tr").first()).toBeVisible();
  const canvas = dialog.locator("canvas");
  const picture = () =>
    canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const original = await picture();
  for (const label of ["DES coverage", "Planck", "WMAP"]) {
    const button = dialog.getByRole("button", { name: label, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await picture()) !== original).toBe(true);
  }
  await canvas.press("ArrowLeft");
  await expect(dialog).not.toContainText("RA 48.300°");
  await dialog.getByLabel("DES reference").selectOption("1");
  await expect(dialog.locator(".desStats output")).toHaveText("0.664");
  await dialog.getByLabel("DES aperture").selectOption("4");
  await expect(dialog.locator(".desComparison")).toHaveCount(0);
  await dialog.getByLabel("DES reference").selectOption("1");
  await dialog.getByLabel("DES weighting").selectOption("0");
  await dialog.getByLabel("DES redshift slice").fill("29");
  await expect(dialog).toContainText("0.875 < z ≤ 0.900");
  await expect(dialog.locator(".desStats output")).toHaveText("1.012");
  await dialog.getByLabel("Find DES ID").fill("362963795");
  await dialog.getByText("Locate", { exact: true }).click();
  await expect(dialog.getByLabel("DES redshift slice")).toHaveValue("0");
  await expect(dialog).toContainText("0.15005 ± 0.00471");
  await dialog.getByText("View this galaxy in 3D ↗").click();
  await expect(page.locator(".atlasTop h1")).toHaveText("DES 362963795");
  await expect(page.locator(".desStrip")).toContainText("20,239 loaded");
  await page.getByText("Cold Spot field ↗").click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".atlasTop h1")).toHaveText("DES 362963795");
});

test("DES · distinguish corrupt data from an empty sky and recover offline", async ({
  page,
}) => {
  const hash = JSON.parse(fs.readFileSync("reports/des.json", "utf8")).sha256;
  const resource = "**/cache/" + hash + ".json";
  await page.route(resource, (r) =>
    r.fulfill({ status: 200, body: "{}", contentType: "application/json" }),
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Eridanus supervoid", { exact: true }).click();
  const open = page.getByText("DES sightline ↗");
  await open.click();
  const dialog = page.locator(".des");
  await expect(dialog.getByRole("alert")).toContainText("missing or damaged");
  await expect(dialog.locator("canvas")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.unroute(resource);
  await page.route("**/cache/planck/*.bin", (r) => r.abort());
  await open.click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Microwave maps unavailable",
  );
  await expect(dialog.locator(".desStats output")).toHaveText("0.747");
  await expect(
    dialog.getByRole("button", { name: "Planck", exact: true }),
  ).toBeDisabled();
});

test("Abell 2744 · link repeated images, ray tracing, parity and redshift provenance", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Gravitational lens", { exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Abell 2744 gravitational lens",
  });
  const groups = dialog.getByLabel("Lensed source");
  await expect(groups.locator("option")).toHaveCount(50);
  await expect(dialog.locator(".lensStamps button")).toHaveCount(3);
  await expect(dialog.locator(".lensResidual")).toContainText("0.109″ RMS");
  await expect(dialog.locator(".lensReadout")).toContainText("3.597551°");
  await dialog.locator(".lensStamps button").nth(1).click();
  await expect(dialog.locator(".lensReadout")).toContainText("1.1b");
  await expect(dialog.locator(".lensResidual")).toContainText("mirrored");
  const map = dialog.getByLabel("Abell 2744 image plane");
  const pixel = () =>
    map.evaluate((c: HTMLCanvasElement) =>
      c.getContext("2d")!.getImageData(422, 310, 8, 8).data.join(","),
    );
  const rgb = await pixel();
  await dialog.getByText("Relative weight", { exact: true }).click();
  await expect.poll(pixel).not.toBe(rgb);
  await dialog.getByText("Magnification", { exact: true }).click();
  await dialog.getByText("Apply model", { exact: true }).click();
  await expect(dialog.getByLabel("Apply lens correction")).toHaveValue("100");
  await dialog.getByText("JD1 · z 9.756").click();
  await expect(groups).toHaveValue("JD1");
  await expect(dialog.locator(".lensResidual")).toContainText("0.493″ RMS");
  await expect(dialog.getByLabel("Apply lens correction")).toHaveValue("0");
  await dialog.getByText("Trace light through time ↗").click();
  await expect(page.locator(".horizon")).toContainText("JD1A · z = 9.756");
  await page.getByText("← Abell 2744", { exact: true }).click();
  await expect(groups).toHaveValue("JD1");
  await groups.selectOption("600.1");
  await expect(dialog.locator(".lensResidual")).toContainText("10.498″ RMS");
  await expect(dialog).toContainText("Large disagreement");
  await groups.selectOption("700.1");
  await expect(dialog).toContainText("No spectroscopic redshift");
  await expect(dialog.getByText("Trace light through time ↗")).toHaveCount(0);
  await dialog.getByLabel("Trial redshift").fill("5");
  await expect(dialog).toContainText("Trial z 5.00");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("Abell 2744 · reject damaged deflection products before displaying an inference", async ({
  page,
}) => {
  const info = JSON.parse(fs.readFileSync("reports/lens.json", "utf8"));
  await page.route("**/cache/" + info.model.key + ".json", (r) =>
    r.fulfill({ contentType: "application/json", body: '""' }),
  );
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Gravitational lens", { exact: true }).click();
  const dialog = page.locator(".lensView");
  await expect(dialog.getByRole("alert")).toContainText("missing or damaged");
  await expect(dialog.locator("canvas")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("UNCOVER · keep observed position fixed while changing detector and mass model", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Gravitational lens", { exact: true }).click();
  const box = page.locator(".lensView");
  const list = box.getByLabel("Lensed source");
  await list.selectOption("600.1");
  const position = box.locator(".lensReadout b");
  const initial = await position.innerText();
  await expect(box.locator(".lensGap")).toHaveCount(4);
  await box.getByRole("button", { name: "Webb", exact: true }).click();
  await expect(box.locator(".lensGap")).toHaveCount(0);
  await box.getByText("Split view", { exact: true }).click();
  const divider = box.getByLabel("Hubble and Webb divider");
  const frame = box.getByLabel("Abell 2744 image plane");
  const center = () =>
    frame.evaluate((el: HTMLCanvasElement) =>
      el.getContext("2d")!.getImageData(400, 400, 30, 30).data.join(","),
    );
  await divider.fill("95");
  const before = await center();
  await divider.fill("5");
  await expect.poll(center).not.toBe(before);
  await expect(position).toHaveText(initial);
  await expect(box.locator(".lensStamps canvas")).toHaveCount(4);
  await expect(box.locator(".lensModels")).toContainText("10.498″ RMS");
  await expect(box.locator(".lensModels")).toContainText("0.167″ RMS");
  await box.getByText("Apply model").click();
  await box.getByText("Magnification", { exact: true }).click();
  const canvas = box.getByLabel("Abell 2744 image plane");
  const sample = () =>
    canvas.evaluate((el: HTMLCanvasElement) =>
      el.getContext("2d")!.getImageData(150, 220, 10, 10).data.join(","),
    );
  const first = await sample();
  await box.getByRole("button", { name: /UNCOVER v2/ }).click();
  await expect.poll(sample).not.toBe(first);
  await expect(box.locator(".lensResidual h3")).toContainText("0.167″ RMS");
  await expect(position).toHaveText(initial);
  await expect(box.getByLabel("Apply lens correction")).toHaveValue("100");
  await box.getByRole("button", { name: "Hubble", exact: true }).click();
  await expect(box.locator(".lensGap")).toHaveCount(4);
  await expect(box.locator(".lensResidual h3")).toContainText("0.167″ RMS");
  await list.selectOption("JD1");
  await expect(box.locator(".lensResidual h3")).toContainText("0.164″ RMS");
});

test("UNCOVER · missing Webb bundle leaves the original Hubble observations usable", async ({
  page,
}) => {
  const hash = JSON.parse(fs.readFileSync("reports/uncover.json", "utf8")).key;
  await page.route("**/cache/" + hash + ".json", (r) => r.abort());
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Gravitational lens", { exact: true }).click();
  const box = page.locator(".lensView");
  await expect(box.getByRole("alert")).toContainText(
    "Webb comparison unavailable",
  );
  await expect(
    box.getByRole("button", { name: "Webb", exact: true }),
  ).toBeDisabled();
  await expect(box.locator(".lensStamps canvas")).toHaveCount(3);
  await expect(box.locator(".lensResidual h3")).toContainText("0.109″ RMS");
});

test("3D surveys · rotate, pick, trace Webb light and slice the complete DES sample", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("Universe in 3D", { exact: true }).click();
  const panel = page.locator(".volumeGrid"),
    canvas = panel.locator("canvas");
  await expect(panel.locator("small")).toContainText("346,746");
  await canvas.press("ArrowRight");
  await expect(panel).toContainText("RA 330.0°");
  await canvas.click();
  await expect(panel.locator(".volumeRead")).toContainText("comoving");
  await panel.getByText("Farthest JADES observation").click();
  await expect(panel.locator(".volumeRead")).toContainText("z 13.20000");
  await panel.getByLabel("Last scattering surface").selectOption("wmap");
  await expect(panel.locator(".volumeRead")).toContainText("WMAP");
  await panel.getByText("Compare this direction ↗").click();
  const microwave = page.getByRole("dialog", { name: "Microwave sky" });
  await expect(microwave).toContainText("Survey direction · JADES DR4");
  const reading = microwave.locator(".paired .skyread");
  await expect(reading).toContainText(/WMAP|Excluded by shared mask/);
  const original = await reading.innerText();
  await microwave.locator(".paired canvas").first().press("ArrowLeft");
  await expect(reading).not.toHaveText(original);
  await microwave.getByText("Cross-power", { exact: true }).click();
  await microwave.getByText("Return to sightline").click();
  await expect(reading).toHaveText(original);
  await microwave.getByText("← Observable universe").click();
  await expect(panel.locator(".volumeRead")).toContainText("z 13.20000");
  await panel.getByText("Follow this light ↗").click();
  await expect(page.getByText(/Use JADES DR4 .*13\.2/)).toBeVisible();
  await page.getByText("3D surveys", { exact: true }).click();
  await panel.getByText("Reset view").click();
  await panel.getByLabel("DES volume sample").selectOption("-2");
  await expect(panel.locator("small")).toContainText("2,840,782", {
    timeout: 60000,
  });
  await canvas.scrollIntoViewIfNeeded();
  const rect = (await canvas.boundingBox())!;
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.6, rect.y + rect.height / 2);
  await expect(panel.locator("small")).toContainText("DES DRAG PREVIEW");
  await expect(panel.locator("small")).toContainText("346,746");
  await page.mouse.up();
  await expect(panel.locator("small")).toContainText("2,840,782");
  await panel.getByLabel("Volume thickness").fill("10");
  await expect(panel.locator("small")).not.toContainText("2,840,782");
  expect(errors).toEqual([]);
});

test("DES light cone · linked sky, control, wedge and galaxy lookup", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Cosmic atlas ↗").click();
  await page.getByText("DES light cone", { exact: true }).click();
  const panel = page.locator(".conePanel");
  await expect(panel).toContainText("Sky cell　1.041 ×");
  await expect(panel).toContainText("Wedge cell　0.736 ×");
  await panel.getByLabel("DES distance wedge").press("ArrowUp");
  await expect(panel.getByLabel("DES cone slice")).toHaveValue("3");
  await panel.getByLabel("DES equal area sky").press("ArrowRight");
  await panel.getByLabel("Density statistic").selectOption("control");
  await panel.getByLabel("Sky strip width").selectOption("84");
  await expect(panel).toContainText("Rows 1–84");
  await panel.getByText("Cold Spot direction").click();
  await panel.getByText("Locate DES 327358411 ↗").click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator(".atlas")).toContainText("DES 327358411");
});
