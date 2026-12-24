/**
 * Runs the page adapter alone in a made-up page, in the page's own world. The built trigger runs in
 * a world of its own; `trigger.spec.ts` tests that.
 */
import type { Page } from "@playwright/test";
import { createBundle } from "./bundle";
import type * as entry from "./page-code-entry";

declare global {
  var luddyPageCode: typeof entry;
}

let bundle: Promise<string> | undefined;

export async function loadPageCode(page: Page): Promise<void> {
  bundle ??= createBundle("./page-code-entry.ts", "luddyPageCode");
  await page.evaluate(await bundle);
}
