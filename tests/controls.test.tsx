// @vitest-environment jsdom
import { test, expect, vi, beforeAll, afterEach } from "vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import pin from "../data/curated/frame.json";
import europa from "../data/curated/europa.json";
const draw = vi.fn();
vi.mock("../src/render/sky", () => ({
  europaLabel: () => null,
  create: () => ({ draw, dispose: () => {} }),
}));
beforeAll(() => {
  const memory = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, s: string) => memory.set(k, s),
    clear: () => memory.clear(),
  });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    {} as WebGL2RenderingContext,
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      json: async () => (url.includes("frames") ? [pin, europa] : {}),
    })),
  );
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});
test("navigate all five chapter stops and control the surface with reduced motion", async () => {
  const { App } = await import("../src/ui/main");
  render(<App />);
  for (const name of ["Clouds", "Full frame", "Orbit", "Surface", "Compare"])
    fireEvent.click(screen.getByRole("button", { name }));
  expect(screen.getByText(/25.0 lunar/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Longitude"), {
    target: { value: "-180" },
  });
  expect(screen.getByText("Jupiter is below the horizon.")).toBeTruthy();
  fireEvent.keyDown(window, { key: "i" });
  expect(screen.getByText("NASA collection")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Offline only"));
  expect(localStorage.getItem("offline")).toBe("yes");
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByText("NASA collection")).toBeNull();
  expect(draw).toHaveBeenCalled();
});
test("collection ranks capture, compares two frames, and filters dates", async () => {
  const { App } = await import("../src/ui/main");
  render(<App />);
  fireEvent.keyDown(window, { key: "2" });
  await screen.findByText("Europa · PIA25334");
  expect(screen.getAllByRole("img").at(-1)?.getAttribute("alt")).toContain(
    "PIA25334",
  );
  fireEvent.click(screen.getByText("Compare side by side"));
  expect(document.querySelectorAll(".pane")).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Capture end"), {
    target: { value: "2019-01-01" },
  });
  expect(document.querySelectorAll(".pane")).toHaveLength(1);
  expect(screen.queryByText("Europa · PIA25334")).toBeNull();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByText("Observations")).toBeNull();
});
test("cosmic atlas supports scale presets, depth slicing, search, and return", async () => {
  const { App } = await import("../src/ui/main");
  const record = {
    data: [["Fixture", 10, 5, 1, 4]],
    credit: "fixture",
    count: 1,
  };
  const catalog = {
    group: { ...record, data: [["Andromeda", 10.68, 41.27, 783, 0]] },
    galaxies: record,
    hip: record,
    deep: record,
  };
  vi.mocked(fetch).mockImplementation(
    async (url) =>
      ({
        json: async () => (String(url).includes("atlas") ? catalog : {}),
      }) as Response,
  );
  render(<App />);
  fireEvent.click(screen.getByText("Cosmic atlas ↗"));
  await screen.findByText("Andromeda");
  expect(screen.getByRole("heading", { name: "Cosmic web" })).toBeTruthy();
  fireEvent.click(screen.getByText("Quasars"));
  const scale = screen.getByLabelText("Atlas scale") as HTMLInputElement;
  expect(+scale.value).toBeGreaterThan(10.9);
  fireEvent.click(screen.getByText("Microwave sky"));
  expect(
    screen.getByRole("heading", { name: "The oldest light we can see" }),
  ).toBeTruthy();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByRole("heading", { name: "Distant quasars" })).toBeTruthy();
  fireEvent.click(screen.getByText("Supervoids"));
  fireEvent.click(screen.getByText("Eridanus supervoid"));
  expect(screen.getByRole("heading", { name: "Eridanus" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Slice depth"), {
    target: { value: "0.4" },
  });
  expect((screen.getByLabelText("Slice depth") as HTMLInputElement).value).toBe(
    "0.4",
  );
  fireEvent.click(screen.getByText("Search /"));
  const input = screen.getByLabelText("Search destinations");
  fireEvent.change(input, { target: { value: "Bootes" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.getByRole("heading", { name: "Boötes Void" })).toBeTruthy();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByLabelText("Atlas scale")).toBeNull();
});
test("the first key immediately after restoring a surface camera opens Observations", async () => {
  const { App } = await import("../src/ui/main");
  const { initial } = await import("../src/tours/chapter");
  localStorage.setItem("chapter1", JSON.stringify({ ...initial, t: 65 }));
  vi.mocked(fetch).mockImplementation(
    async (url) =>
      ({
        json: async () => (String(url).includes("frames") ? [pin, europa] : {}),
      }) as Response,
  );
  render(<App />);
  expect(document.documentElement.dataset.shortcuts).toBe("ready");
  expect(screen.getByText(/Europa · Surface model/)).toBeTruthy();
  fireEvent.keyDown(window, { key: "2" });
  fireEvent.click(
    await screen.findByRole("button", { name: "Compare side by side" }),
  );
  expect(document.querySelectorAll(".pane")).toHaveLength(2);
});
test("all core planets have reviewed images and Neptune opens two distinct filter sets", async () => {
  const { Collection } = await import("../src/ui/Collection");
  const { default: planets } = await import("../data/curated/planets.json");
  vi.mocked(fetch).mockImplementation(
    async () => ({ json: async () => [pin, europa, ...planets] }) as Response,
  );
  render(<Collection initialTarget="899" onClose={() => {}} />);
  await screen.findByText(/green, orange/, { selector: ".meta" });
  expect(
    screen.getByText(/blue, green, methane absorption/, { selector: ".meta" }),
  ).toBeTruthy();
  expect(document.querySelectorAll(".pane")).toHaveLength(2);
  const target = screen.getByLabelText("Target") as HTMLSelectElement;
  for (const id of [199, 299, 399, 499, 599, 699, 799, 899]) {
    fireEvent.change(target, { target: { value: String(id) } });
    expect(document.querySelector(".pane img")).toBeTruthy();
    expect(document.querySelector(".pane a")?.getAttribute("href")).toMatch(
      /^https:\/\/science.nasa.gov/,
    );
  }
});
