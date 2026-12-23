import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { compileTimeConstants, readBuildSettings } from "./src/shared/config/build-settings";

const SPEED_BUDGET_MS = 5_000;
const FULL_COVERAGE = { lines: 100, branches: 100 };

export default defineConfig({
  // Tests see a build with every part, whatever the shell has set.
  define: compileTimeConstants(readBuildSettings({ mode: "e2e", env: {} })),
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    testTimeout: SPEED_BUDGET_MS,
    restoreMocks: true,
    unstubGlobals: true,
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["{src,scripts,tests}/**/*.test.ts"],
          setupFiles: ["tests/setup/network-guard.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["{src,scripts,tests}/**/*.test.tsx"],
          setupFiles: ["tests/setup/network-guard.ts", "tests/setup/dom.ts"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}", "scripts/**/*.mjs"],
      exclude: ["src/entrypoints/**", "**/*.test.{ts,tsx}", "**/*.d.ts"],
      reporter: ["text", "json-summary"],
      thresholds: {
        lines: 80,
        branches: 80,
        "src/shared/messaging/gate.ts": FULL_COVERAGE,
        "src/shared/storage/vault.ts": FULL_COVERAGE,
        "src/shared/net/**": FULL_COVERAGE,
        "src/features/providers/domain/**": FULL_COVERAGE,
        "src/features/research/domain/**": FULL_COVERAGE,
        "src/features/privacy-data/application/**": FULL_COVERAGE,
        "scripts/check-release.mjs": FULL_COVERAGE,
      },
    },
  },
});
