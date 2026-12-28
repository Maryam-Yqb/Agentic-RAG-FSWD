import { defineConfig } from "@playwright/test";

// Runs against a server that is already up, with the built app (see README, Tests).
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:8000",
    // set E2E_CHANNEL=chrome to use an installed Chrome instead of downloading one
    channel: process.env.E2E_CHANNEL,
    screenshot: "only-on-failure",
  },
});
