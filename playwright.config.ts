import { defineConfig } from "@playwright/test";
export default defineConfig({
  use: {
    baseURL: "http://127.0.0.1:5192",
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: "npm run dev -- --port 5192 --strictPort",
    url: "http://127.0.0.1:5192",
  },
  timeout: process.env.BENCH ? 140000 : 35000,
  expect: { timeout: 7000 },
});
