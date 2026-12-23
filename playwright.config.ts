import { defineConfig } from "@playwright/test";

// The projects get their browsers and extension builds in T-014.
export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: "list",
  projects: [{ name: "chromium" }, { name: "chrome-116" }, { name: "production-build" }],
});
