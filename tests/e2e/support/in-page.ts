/**
 * Opens a page of the made-up LinkedIn. In in-page mode Chrome starts Luddy's trigger there by itself.
 * A test that must do something before that opens the page bare and starts the trigger later.
 */
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { PAGES, type PageName } from "../../fixtures/linkedin/v1/pages";
import { installTextTraps, takeTextReads } from "../../fixtures/linkedin/v1/text-traps";
import { LINKEDIN_ORIGIN } from "./hosts";
import { openPage } from "./open-page";

type Luddy = Readonly<{ context: BrowserContext; worker: Worker }>;

/** Runs in the same world as the trigger, which the page cannot reach. */
const inject = (worker: Worker, page: Page, script: string) =>
  worker.evaluate(`(async () => {
    const [tab] = await chrome.tabs.query({ url: ${JSON.stringify(page.url().split("#")[0])} });
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      ${script},
    });
    return result;
  })()`);

export const startTrigger = (worker: Worker, page: Page) =>
  inject(worker, page, `files: ["trigger.js"]`);

export async function openLinkedIn(
  { context }: Pick<Luddy, "context">,
  name: PageName,
): Promise<Page> {
  const page = await context.newPage();
  await openPage(page, `${LINKEDIN_ORIGIN}${PAGES[name].path}`);
  return page;
}

/** Without a trigger, until `startTrigger` or the next change of the settings. */
export async function openBare(luddy: Luddy, name: PageName): Promise<Page> {
  await luddy.worker.evaluate(() => chrome.scripting.unregisterContentScripts());
  return openLinkedIn(luddy, name);
}

/** With a note of every text that Luddy reads, from the beginning. */
export async function openWithTrigger(luddy: Luddy, name: PageName): Promise<Page> {
  const page = await openBare(luddy, name);
  await inject(luddy.worker, page, `func: ${installTextTraps.toString()}`);
  await startTrigger(luddy.worker, page);
  return page;
}

/** What Luddy has read of the texts in the page since the last call. */
export const textReads = (worker: Worker, page: Page) =>
  inject(worker, page, `func: ${takeTextReads.toString()}`);

export const triggersIn = (page: Page) => page.locator("[data-luddy=trigger]").getByRole("button");

/** The one card that is open. */
export const cardIn = (page: Page) => page.getByRole("region", { name: "Luddy drafts" });

/** What a trigger covers. A dialog floats over the page behind it, so that is not compared. */
export const overlaps = (page: Page) =>
  page.evaluate(() => {
    const hosts = [...document.querySelectorAll("[data-luddy=trigger]")];
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const boxes: { name: string; box: DOMRect; layer: Element | null }[] = [];
    const layerOf = (one: Element | null) => one?.closest("[role=dialog]") ?? null;
    while (texts.nextNode()) {
      const range = new Range();
      range.selectNodeContents(texts.currentNode);
      for (const box of range.getClientRects()) {
        boxes.push({
          name: texts.currentNode.textContent ?? "",
          box,
          layer: layerOf(texts.currentNode.parentElement),
        });
      }
    }
    for (const one of document.querySelectorAll("button,img,[role=textbox],input,textarea")) {
      boxes.push({ name: one.outerHTML, box: one.getBoundingClientRect(), layer: layerOf(one) });
    }
    return hosts.flatMap((host) => {
      const own = host.getBoundingClientRect();
      return boxes
        .filter(
          ({ box, layer }) =>
            layer === layerOf(host) &&
            box.width > 0 &&
            box.height > 0 &&
            box.left < own.right &&
            box.right > own.left &&
            box.top < own.bottom &&
            box.bottom > own.top,
        )
        .map(({ name }) => name);
    });
  });
