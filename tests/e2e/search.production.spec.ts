/** The default production build has no search service: two choices and no trace of a third (AC-030a). */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "./support/setup";

const PRODUCTION = fileURLToPath(new URL("../../.output/production/chrome-mv3", import.meta.url));

/**
 * Its name, its address and its request. The ID in the closed list of the message contract stays: it
 * is part of no text, and nothing in this build answers to it.
 */
const SIGNS = /Tavily|tavily\.com|search_depth|include_answer/;

test("no file of the production build names the search service", () => {
  const files = readdirSync(PRODUCTION, { recursive: true, encoding: "utf8" }).filter((name) =>
    /\.(js|json|html|css)$/.test(name),
  );

  expect(files.length).toBeGreaterThan(0);
  for (const name of files) {
    expect(readFileSync(join(PRODUCTION, name), "utf8"), name).not.toMatch(SIGNS);
  }
});

test("ST2 offers two choices and no key form", async ({ context, extensionId, readyExtension }) => {
  await readyExtension({ mode: "side-panel", provider: null });
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/app.html#/search`);

  await expect(page.getByRole("radio")).toHaveCount(2);
  await expect(page.locator("input[type=password]")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/key/i);
});
