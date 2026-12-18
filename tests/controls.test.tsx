// @vitest-environment jsdom
import { test, expect, vi, beforeAll, afterEach } from "vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import pin from "../data/curated/frame.json";
import europa from "../data/curated/europa.json";
const draw = vi.fn();
vi.mock("../src/render/sky", () => ({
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
