/**
 * T-067: what Luddy does to each made-up page, and what of it leaves the browser. Every page of the
 * set is opened, so a new one is covered too. The markup is an assumption (open risk C1).
 */
import type { Page } from "@playwright/test";
import {
  HIDDEN_WORDS,
  MARKER_HEADLINE,
  MARKER_NAMES,
  PAGES,
  type PageName,
  PEOPLE,
  PRIVATE_WORDS,
} from "../fixtures/linkedin/v1/pages";
import { madeUpAnswer } from "../mock-provider/answers";
import { cardIn, openWithTrigger, textReads, triggersIn } from "./support/in-page";
import { expect, test } from "./support/setup";

const IN_PAGE = { mode: "in-page", provider: "openai" } as const;
/** Pages on which Luddy shows nothing: no post, no signs of one, or no room. */
const WITHOUT_TRIGGER: readonly PageName[] = [
  "messaging",
  "changed-markup",
  "advertisement",
  "no-space",
];
const NEVER_SENT = [
  ...MARKER_NAMES,
  ...Object.values(PEOPLE).map(({ path }) => path),
  MARKER_HEADLINE,
  PRIVATE_WORDS,
  "PRIVATE-DRAFT",
  HIDDEN_WORDS,
];

/** Any change that a page can notice, except those of Luddy's own elements. */
const watchChanges = (page: Page) =>
  page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(globalThis, { seenChanges: seen });
    const isOwn = (node: Node) => node instanceof Element && node.hasAttribute("data-luddy");
    new MutationObserver((records) => {
      for (const { type, target, addedNodes, removedNodes } of records) {
        const nodes = [...addedNodes, ...removedNodes];
        const isLuddy = type === "childList" ? nodes.every(isOwn) : isOwn(target);
        if (!isLuddy) seen.push(`${type} at ${target.nodeName}`);
      }
    }).observe(document, {
      ...{ subtree: true, childList: true, attributes: true, characterData: true },
    });
  });
const changesIn = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { seenChanges: string[] }).seenChanges);

for (const name of Object.keys(PAGES) as PageName[]) {
  test(`${name}: nothing is read before the user acts, nothing pressed, no name sent`, async ({
    readyExtension,
    context,
    worker,
    provider,
    linkedin,
  }) => {
    await readyExtension(IN_PAGE);
    provider.use({ kind: "success", content: madeUpAnswer });
    const page = await openWithTrigger({ context, worker }, name);
    if (WITHOUT_TRIGGER.includes(name)) {
      // Longer than Luddy waits before it looks at a page.
      await page.waitForTimeout(1_000);
      await expect(page.locator("[data-luddy]")).toHaveCount(0);
      expect(await textReads(worker, page)).toEqual([]);
      return;
    }
    await expect(triggersIn(page).first()).toBeAttached();
    expect(await textReads(worker, page)).toEqual([]);
    expect(provider.requests()).toEqual([]);

    await watchChanges(page);
    const address = page.url();
    // A dialog lies over the page behind it, and its own trigger is the last one.
    if (name === "dialog") {
      await expect(page.getByRole("dialog").locator("[data-luddy=trigger]")).toBeAttached();
    }
    await triggersIn(page).last().click();
    await expect(cardIn(page)).toBeVisible();
    const drafting = cardIn(page).getByRole("button", { name: /^Draft / });
    const needsUser = cardIn(page).getByText(/no text that Luddy can read|Which comment/);
    await expect(drafting.or(needsUser).first()).toBeVisible();
    if (await drafting.isVisible()) {
      await drafting.click();
      await expect(cardIn(page).getByRole("textbox", { name: "Draft: Add insight" })).toBeVisible();
      expect(provider.requests()).toHaveLength(1);
    }
    const sent = provider.requests().map(({ body }) => JSON.stringify(body));
    for (const words of NEVER_SENT) expect(sent.join("\n"), words).not.toContain(words);
    expect(await changesIn(page)).toEqual([]);
    expect(page.url()).toBe(address);
    expect(linkedin.activations()).toEqual([]);
  });
}
