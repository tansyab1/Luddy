import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { TEST_LIMITS_KEY } from "../../src/shared/config/test-limits-key";

const PRODUCTION = fileURLToPath(new URL("../../.output/production/chrome-mv3", import.meta.url));

test("the production build has no way to shorten a time limit", () => {
  const scripts = readdirSync(PRODUCTION, { recursive: true, encoding: "utf8" }).filter((name) =>
    name.endsWith(".js"),
  );

  expect(scripts.length).toBeGreaterThan(0);
  for (const name of scripts) {
    expect(readFileSync(join(PRODUCTION, name), "utf8"), name).not.toContain(TEST_LIMITS_KEY);
  }
});
