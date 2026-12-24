/** The frame of the app page in a real browser: layout, accessibility and the first route. */
import type { BrowserContext } from "@playwright/test";
import { expect, test } from "./support/fixtures";
import { overflowOf, PAGE_WIDTHS, problemsOf } from "./support/screens";
import { loadWorkerCode, type WorkerCode } from "./support/worker-code";

declare const luddyTestCode: WorkerCode;

/** The last step shows itself only after the others: `slice.spec.ts` looks at it. */
const SETUP = ["consent", "mode", "connect"];
const SETTINGS = ["providers", "search", "voice", "appearance", "data"];
const CONTENT_MAX_WIDTH = 1120;

const openApp = async (context: BrowserContext, extensionId: string, hash = "") => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/app.html${hash}`);
  return page;
};

/** One test for each page and theme: all pages in one test take too long on a busy machine. */
for (const colorScheme of ["light", "dark"] as const) {
  for (const route of [...SETUP, ...SETTINGS]) {
    test(
      `${route} fits and is accessible, ${colorScheme}`,
      { tag: "@a11y" },
      async ({ context, extensionId }) => {
        const page = await openApp(context, extensionId, `#/${route}`);
        await page.emulateMedia({ colorScheme });
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        for (const width of PAGE_WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          expect(await overflowOf(page), `${route} at ${width}`).toBe(0);
        }
        expect(await problemsOf(page), route).toEqual([]);
      },
    );
  }
}

test("the settings navigation is above the content, and beside it from 1024", async ({
  context,
  extensionId,
}) => {
  const page = await openApp(context, extensionId, "#/voice");
  const boxOf = async (role: "navigation" | "main") => {
    const box = await page.getByRole(role).boundingBox();
    if (!box) throw new Error(`${role} is not visible`);
    return box;
  };
  await page.setViewportSize({ width: 768, height: 800 });
  const [navAbove, mainBelow] = [await boxOf("navigation"), await boxOf("main")];
  expect(mainBelow.y).toBeGreaterThanOrEqual(navAbove.y + navAbove.height);

  await page.setViewportSize({ width: 1440, height: 800 });
  const [nav, main] = [await boxOf("navigation"), await boxOf("main")];
  expect(main.x).toBeGreaterThan(nav.x + nav.width);
  expect(main.y).toBe(nav.y);
  expect(nav.x).toBe((1440 - CONTENT_MAX_WIDTH) / 2);
});

test("keyboard: skip link, then the settings; each page gives focus to its title", async ({
  context,
  extensionId,
}) => {
  const page = await openApp(context, extensionId, "#/providers");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeInViewport();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Evidence search" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveTitle("Evidence search – Luddy settings");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("without a page in its address it opens the first step that is not done", async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await openApp(context, extensionId);
  await expect(page).toHaveURL(/#\/consent$/);

  await loadWorkerCode(worker);
  await worker.evaluate(async () => {
    const { createStateRepository, DISCLOSURE_VERSION } = luddyTestCode;
    const state = createStateRepository({ onWrite: () => Promise.resolve() });
    await state.saveConsent({ version: DISCLOSURE_VERSION, agreedAt: "2026-12-23T10:00:00.000Z" });
    await state.updateSettings({ mode: "side-panel" });
  });
  const next = await openApp(context, extensionId, "#/nowhere");
  await expect(next).toHaveURL(/#\/connect$/);
});

test("the text has the font and size of the design system, not those of Chrome", async ({
  context,
  extensionId,
}) => {
  const page = await openApp(context, extensionId, "#/voice");
  const look = await page.evaluate(async () => {
    await document.fonts.ready;
    const { fontFamily, fontSize, lineHeight } = getComputedStyle(document.body);
    const isLoaded = [...document.fonts].some(({ status }) => status === "loaded");
    return { font: fontFamily.split(",")[0], fontSize, lineHeight, isLoaded };
  });

  // Chrome gives the body of every extension page its own font and 75% of the size.
  expect(look).toEqual({
    font: '"Inter Variable"',
    fontSize: "16px",
    lineHeight: "24.8px",
    isLoaded: true,
  });
});
