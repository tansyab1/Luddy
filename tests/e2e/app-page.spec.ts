/** The frame of the app page in a real browser: layout, accessibility and the first route. */
import AxeBuilder from "@axe-core/playwright";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./support/fixtures";
import { loadWorkerCode, type WorkerCode } from "./support/worker-code";

declare const luddyTestCode: WorkerCode;

const SETUP = ["consent", "mode", "connect", "finish"];
const SETTINGS = ["providers", "search", "voice", "appearance", "data"];
const WIDTHS = [320, 768, 1024, 1440];
const CONTENT_MAX_WIDTH = 1120;

const openApp = async (context: BrowserContext, extensionId: string, hash = "") => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/app.html${hash}`);
  return page;
};

const problemsOf = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(" ")}`);
};
const overflowOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const colorScheme of ["light", "dark"] as const) {
  test(
    `every page fits and is accessible, ${colorScheme}`,
    { tag: "@a11y" },
    async ({ context, extensionId }) => {
      const page = await openApp(context, extensionId, "#/consent");
      await page.emulateMedia({ colorScheme });
      for (const route of [...SETUP, ...SETTINGS]) {
        await page.goto(`chrome-extension://${extensionId}/app.html#/${route}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          expect(await overflowOf(page), `${route} at ${width}`).toBe(0);
        }
        expect(await problemsOf(page), route).toEqual([]);
      }
    },
  );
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
