import { defineConfig } from "@playwright/test";
import type { BuildMode } from "./src/shared/config/build-settings";
import { CHROME_116_PATH } from "./scripts/install-browsers.mjs";

/** Specs that read or load the production build only. */
const PRODUCTION_SPECS = "*.production.spec.ts";
const IS_CI = Boolean(process.env.CI);

/**
 * End-to-end tests run on Chromium and on Chrome 116, the oldest supported version. Tags choose what
 * a script runs: `@a11y`, `@visual`, `@perf` and `@nightly`.
 */
export default defineConfig<{ buildMode: BuildMode }>({
  testDir: "tests/e2e",
  forbidOnly: IS_CI,
  retries: 0,
  reporter: IS_CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { trace: "retain-on-failure" },
  projects: [
    // This channel is the full browser. Playwright's small headless one loads no extension.
    { name: "chromium", testIgnore: PRODUCTION_SPECS, use: { channel: "chromium" } },
    {
      name: "chrome-116",
      testIgnore: PRODUCTION_SPECS,
      use: {
        launchOptions: {
          executablePath: CHROME_116_PATH,
          // In this version plain `--headless` is the old mode, which loads no extension.
          args: ["--headless=new"],
          ignoreDefaultArgs: ["--headless"],
        },
      },
    },
    {
      name: "production-build",
      testMatch: ["smoke.spec.ts", PRODUCTION_SPECS],
      use: { channel: "chromium", buildMode: "production" },
    },
  ],
});
