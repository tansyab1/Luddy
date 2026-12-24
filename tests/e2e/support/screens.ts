/** Luddy's own pages, and what every test checks on them. */
import AxeBuilder from "@axe-core/playwright";
import type { BrowserContext, Page } from "@playwright/test";
import { expect } from "./fixtures";

export const PANEL_WIDTHS = [320, 400, 560];
export const PAGE_WIDTHS = [320, 768, 1024, 1440];

/** The tab that Chrome opens by itself after the install. */
export async function installTab(context: BrowserContext): Promise<Page> {
  const isIt = (page: Page) => page.url().endsWith("/app.html#/consent");
  await expect.poll(() => context.pages().filter(isIt).length).toBe(1);
  const page = context.pages().find(isIt);
  if (!page) throw new Error("There is no setup tab");
  await page.bringToFront();
  return page;
}

/** The page of the side panel in a tab: Playwright cannot reach the panel itself. */
export async function openPanelPage(context: BrowserContext, extensionId: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  return page;
}

/** Colours fade for a moment after a change. axe and a picture must see the end of it. */
export const settled = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    const ends = document
      .getAnimations()
      .filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity)
      .map(({ finished }) => finished.catch(() => undefined));
    await Promise.all(ends);
  });

/** Every rule of axe, not only the serious ones. */
export async function problemsOf(page: Page): Promise<string[]> {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(" ")}`);
}

/** How far the page can be scrolled sideways, which must be 0. */
export const overflowOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** At each width: nothing scrolls sideways. At the last one, and in both themes: axe finds nothing. */
export async function expectFitAndAccessible(page: Page, widths: readonly number[], name: string) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    expect(await overflowOf(page), `${name} at ${width}`).toBe(0);
  }
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    expect(await problemsOf(page), `${name}, ${colorScheme}`).toEqual([]);
  }
}
