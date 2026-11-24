import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/ui",
  workers: 1,
  use: {
    browserName:
      process.env.PAGESPLICE_UI_BROWSER === "webkit" ? "webkit" : "chromium",
    channel:
      process.env.PAGESPLICE_UI_BROWSER === "webkit" ? undefined : "chromium",
    baseURL: "http://127.0.0.1:1420",
    viewport: { width: 1320, height: 860 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm dev",
    url: "http://127.0.0.1:1420",
    reuseExistingServer: !process.env.CI,
  },
});
