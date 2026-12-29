/** Luddy's own pages, and what every test checks on them. */
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { violationsOf } from "./axe";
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

/**
 * The page of the side panel, which takes this tab for the one beside it. Opened as a tab it would
 * find itself in front. Only the answer to that one question is made up.
 */
export async function openPanelBeside(
  {
    context,
    worker,
    extensionId,
  }: Readonly<{
    context: BrowserContext;
    worker: Worker;
    extensionId: string;
  }>,
  page: Page,
): Promise<Page> {
  const tabId = await worker.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url });
    return tab?.id ?? -1;
  }, page.url());
  const panel = await context.newPage();
  await panel.addInitScript((id) => {
    const query = () => Promise.resolve([{ id }]);
    Object.defineProperty(chrome.tabs, "query", { value: query });
  }, tabId);
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  return panel;
}

/** What Chrome's real side panel shows. Playwright cannot reach it, but a page of Luddy can. */
export const realPanelText = (own: Page) =>
  own.evaluate(() => {
    const views = chrome.extension.getViews();
    const panel = views.find(({ location }) => location.pathname === "/sidepanel.html")?.document;
    const fields = [...(panel?.querySelectorAll("textarea") ?? [])].map(({ value }) => value);
    // A panel that is just opening has a document without a body: a poll must look again then.
    return [panel?.querySelector("body")?.innerText ?? "", ...fields].join("\n");
  });

/** Every rule of axe, not only the serious ones. */
export async function problemsOf(page: Page): Promise<string[]> {
  return (await violationsOf(page)).map(({ text }) => text);
}

/** How far the page can be scrolled sideways, which must be 0. */
export const overflowOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export const THEMES = ["light", "dark"] as const;

/**
 * At each width: nothing scrolls sideways. At the last one, and in both themes: axe finds nothing. A
 * test with a long way to its screen takes one theme, and another test the other.
 */
export async function expectFitAndAccessible(
  page: Page,
  widths: readonly number[],
  name: string,
  themes: readonly (typeof THEMES)[number][] = THEMES,
) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    expect(await overflowOf(page), `${name} at ${width}`).toBe(0);
  }
  for (const colorScheme of themes) {
    await page.emulateMedia({ colorScheme });
    expect(await problemsOf(page), `${name}, ${colorScheme}`).toEqual([]);
  }
}
