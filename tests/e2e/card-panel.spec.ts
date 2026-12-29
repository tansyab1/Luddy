/** T-066: from the card to the side panel. The markup is an assumption (open risk C1). */
import type { Page } from "@playwright/test";
import { DRAFTS, madeUpAnswer } from "../mock-provider/answers";
import { cardIn, openLinkedIn, triggersIn } from "./support/in-page";
import { openPanelBeside, problemsOf, realPanelText } from "./support/screens";
import { expect, test } from "./support/setup";

const IN_PAGE = { mode: "in-page", provider: "openai" } as const;
const NOTE = /^Public posts and comments only\./;
const EDIT = "My edited words";

const button = (page: Page, name: string) =>
  cardIn(page).getByRole("button", { name, exact: true });
const draftIn = (page: Page) => page.getByRole("textbox", { name: "Draft: Add insight" });
const draftFor = async (page: Page, post = 0) => {
  await triggersIn(page).nth(post).click();
  await button(page, "Draft comments").click();
  await expect(draftIn(page)).toHaveValue(DRAFTS.insight);
};
/** As LinkedIn does it: a new address and new elements, but no page load. */
const goTo = (page: Page, path: string) =>
  page.evaluate((to) => {
    history.pushState(null, "", to);
    document.querySelector("main")?.append(document.createElement("p"));
  }, path);

test.beforeEach(({ provider }) => {
  provider.use({ kind: "success", content: madeUpAnswer });
});

test("Side panel only with drafts in an open card: Luddy leaves the page, the drafts do not get lost (AC-017d)", async ({
  readyExtension,
  context,
  worker,
  extensionId,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  const panel = await openPanelBeside({ context, worker, extensionId }, page);
  await page.bringToFront();
  await draftFor(page);
  await draftIn(page).fill(EDIT);
  // Chrome does this when the user goes to another tab. Playwright keeps every tab focused.
  await draftIn(page).blur();

  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/appearance`);
  await app.getByRole("radio", { name: "Side panel only" }).click();
  await app.getByRole("button", { name: "Save choice" }).click();
  await expect(app.getByRole("status")).toHaveText("Saved.");

  await expect(page.locator("[data-luddy=trigger], [data-luddy=card]")).toHaveCount(0);
  // Chrome never takes away the access of this build, because its manifest demands it. That Luddy
  // gives it back is tested in `tests/wiring/messages.test.ts`.
  const scripts = () => worker.evaluate(() => chrome.scripting.getRegisteredContentScripts());
  await expect.poll(scripts).toEqual([]);
  // This heading is what ux-spec SP1 shows for "Kept drafts".
  await expect(panel.getByRole("heading", { name: "Drafts for “A made-up post.”" })).toBeVisible();
  await expect(draftIn(panel)).toHaveValue(EDIT);
});

test("Research this post: the panel opens with the post, and nothing is sent (R-011)", async ({
  readyExtension,
  context,
  extensionId,
  provider,
  linkedin,
}) => {
  await readyExtension(IN_PAGE);
  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/data`);
  const page = await openLinkedIn({ context }, "open-boxes");
  await draftFor(page);
  await draftIn(page).fill(EDIT);
  provider.clear();
  await button(page, "Research this post").click();

  await expect(cardIn(page).getByText("Research opened in the side panel")).toBeAttached();
  await expect.poll(() => realPanelText(app)).toMatch(/A made-up post/);
  await expect(draftIn(page)).toHaveValue(EDIT);
  expect(provider.requests()).toEqual([]);
  expect(linkedin.activations()).toEqual([]);
});

test("the note about private text comes with the first edit of the page's text (ux-spec 6.4)", async ({
  readyExtension,
  context,
  worker,
  extensionId,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  const panel = await openPanelBeside({ context, worker, extensionId }, page);
  await expect(panel.getByText(NOTE)).toBeVisible();
  await page.bringToFront();
  await triggersIn(page).first().click();
  await button(page, "Research this post").click();
  await panel.bringToFront();

  await expect(panel.getByRole("tab", { name: "Research" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const field = panel.getByRole("textbox", { name: "Post text" });
  await expect(field).toHaveValue(/A made-up post/);
  await expect(panel.getByText(NOTE)).toHaveCount(0);
  await field.fill("A made-up post. And my words.");
  await expect(panel.getByText(NOTE)).toBeVisible();
  expect(await problemsOf(panel)).toEqual([]);
});

test("the panel follows the page: messages, not recognised, and back (AC-024a, AC-024b)", async ({
  readyExtension,
  context,
  worker,
  extensionId,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await expect(triggersIn(page)).toHaveCount(3);
  const panel = await openPanelBeside({ context, worker, extensionId }, page);
  const off = panel.getByText("Luddy is off on LinkedIn pages with private messages.");
  const unknown = panel.getByText(/^Luddy does not recognise this page\./);
  await expect(panel.getByRole("textbox", { name: "Post text" })).toBeVisible();
  await expect(off.or(unknown)).toHaveCount(0);

  await page.bringToFront();
  await goTo(page, "/messaging/thread/1/");
  await expect(off).toBeVisible();
  await goTo(page, "/feed/");
  await expect(off).toHaveCount(0);

  await page.evaluate(() => document.querySelectorAll("article").forEach((one) => one.remove()));
  await expect(unknown).toBeVisible();
  await expect(panel.getByRole("textbox", { name: "Post text" })).toBeEditable();
  await page.reload();
  await expect(unknown).toHaveCount(0);
});

test("drafts of the page come into a panel that is open already (R-033)", async ({
  readyExtension,
  context,
  worker,
  extensionId,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  const panel = await openPanelBeside({ context, worker, extensionId }, page);
  await page.bringToFront();
  await draftFor(page);
  await expect(draftIn(panel)).toHaveValue(DRAFTS.insight);
  await draftIn(page).fill(EDIT);
  await expect(draftIn(panel)).toHaveValue(EDIT);
});
