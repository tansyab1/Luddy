/** T-065: an open card while settings and the page change. The markup is an assumption (open risk C1). */
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { DRAFTS, madeUpAnswer } from "../mock-provider/answers";
import { cardIn, openLinkedIn, triggersIn } from "./support/in-page";
import { openPanelBeside, realPanelText } from "./support/screens";
import { expect, test } from "./support/setup";
import { loadWorkerCode, type WorkerCode } from "./support/worker-code";

declare const luddyTestCode: WorkerCode;

const IN_PAGE = { mode: "in-page", provider: "openai" } as const;
const OPENAI = /^Sends to OpenAI, /;
const ANTHROPIC = /^Sends to Anthropic, /;

const button = (page: Page, name: string) =>
  cardIn(page).getByRole("button", { name, exact: true });
const draftIn = (page: Page) => cardIn(page).getByRole("textbox", { name: "Draft: Add insight" });
const openCard = async (page: Page, post = 0) => {
  await triggersIn(page).nth(post).click();
  await expect(button(page, "Draft comments")).toBeVisible();
};
const draftFor = async (page: Page, post = 0) => {
  await openCard(page, post);
  await button(page, "Draft comments").click();
  await expect(draftIn(page)).toHaveValue(DRAFTS.insight);
};
const useInSettings = async (context: BrowserContext, extensionId: string, provider: string) => {
  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/providers`);
  const entry = app.getByRole("listitem", { name: provider, exact: true });
  await entry.getByRole("button", { name: "Use this" }).click();
  await expect(entry.getByRole("button", { name: "Use this" })).toHaveCount(0);
  await app.close();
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

test("the cards of two tabs show the new line at once and keep every word (AC-032a, AC-032d)", async ({
  readyExtension,
  context,
  extensionId,
  provider,
}) => {
  await readyExtension({ ...IN_PAGE, provider: "anthropic" });
  await readyExtension(IN_PAGE);
  const pages = [
    await openLinkedIn({ context }, "open-boxes"),
    await openLinkedIn({ context }, "card-widths"),
  ] as const;
  const [first, second] = pages;
  await draftFor(first);
  await draftIn(first).fill("My edited words");
  await openCard(second);
  // One in each tab: the card of the other tab stays open.
  await expect(cardIn(first)).toHaveCount(1);
  for (const page of pages) await expect(cardIn(page).getByText(OPENAI)).toBeVisible();

  await useInSettings(context, extensionId, "Anthropic");

  for (const page of pages) await expect(cardIn(page).getByText(ANTHROPIC)).toBeVisible();
  await expect(draftIn(first)).toHaveValue("My edited words");
  provider.clear();
  await second.bringToFront();
  await button(second, "Draft comments").click();
  await expect(draftIn(second)).toBeVisible();
  expect(provider.requests().map(({ format }) => format)).toEqual(["anthropic"]);
});

/** Changes what is stored and tells nobody. */
const changeSilently = async (worker: Worker) => {
  await loadWorkerCode(worker);
  await worker.evaluate(() =>
    luddyTestCode
      .createStateRepository({ onWrite: () => Promise.resolve() })
      .updateSettings({ activeProvider: "anthropic" }),
  );
};

test("without the signal nothing is sent, and the card shows where it goes now (AC-020d, AC-032c)", async ({
  readyExtension,
  context,
  worker,
  provider,
}) => {
  await readyExtension({ ...IN_PAGE, provider: "anthropic" });
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await openCard(page);
  await changeSilently(worker);
  await button(page, "Draft comments").click();

  await expect(cardIn(page).getByRole("alert")).toContainText(
    "Your AI or search settings changed, so nothing was sent.",
  );
  await expect(cardIn(page).getByText(ANTHROPIC)).toBeVisible();
  expect(provider.requests()).toEqual([]);
  await button(page, "Draft comments").click();
  await expect(draftIn(page)).toBeVisible();
  expect(provider.requests().map(({ format }) => format)).toEqual(["anthropic"]);
});

/** Private messages are shown, all of Luddy leaves, and the next page brings it back with its draft. */
const leaveAndReturn = async (page: Page, path: string) => {
  await goTo(page, path);
  await expect(page.locator("[data-luddy=trigger], [data-luddy=card]")).toHaveCount(0);
  await goTo(page, "/feed/");
  await page.getByRole("button", { name: "Luddy, drafts kept" }).click();
  await expect(draftIn(page)).toHaveValue("My edited words");
};
for (const path of ["/messaging/thread/1/", "/sales/inbox/2", "/talent/inbox"]) {
  test(`private messages at ${path}: all of Luddy leaves, and it is back on the next page (AC-024b)`, async ({
    readyExtension,
    context,
    linkedin,
  }) => {
    await readyExtension(IN_PAGE);
    const page = await openLinkedIn({ context }, "open-boxes");
    await draftFor(page);
    await draftIn(page).fill("My edited words");
    await leaveAndReturn(page, path);
    expect(linkedin.activations()).toEqual([]);
  });
}

test("the settings change while messages are shown: Luddy still comes back, a second time (AC-024b)", async ({
  readyExtension,
  context,
  extensionId,
  linkedin,
}) => {
  await readyExtension({ ...IN_PAGE, provider: "anthropic" });
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await draftFor(page);
  await draftIn(page).fill("My edited words");
  await leaveAndReturn(page, "/messaging/thread/1/");

  await goTo(page, "/messaging/");
  await expect(page.locator("[data-luddy=trigger], [data-luddy=card]")).toHaveCount(0);
  await useInSettings(context, extensionId, "Anthropic");
  await goTo(page, "/feed/");
  await page.getByRole("button", { name: "Luddy, drafts kept" }).click();
  await expect(draftIn(page)).toHaveValue("My edited words");
  await expect(cardIn(page).getByText(ANTHROPIC)).toBeVisible();
  expect(linkedin.activations()).toEqual([]);
});

test("the page throws the post away: no error there, and the drafts wait in the panel (AC-028c)", async ({
  readyExtension,
  context,
  worker,
  extensionId,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await draftFor(page, 1);
  await draftIn(page).fill("My edited words");
  await page.evaluate(() => document.querySelectorAll("article")[1]?.remove());
  await expect(page.locator("[data-luddy=card]")).toHaveCount(0);

  const panel = await openPanelBeside({ context, worker, extensionId }, page);
  await expect(panel.getByRole("heading", { name: /^Drafts for “/ })).toBeVisible();
  await expect(panel.getByLabel("Draft: Add insight")).toHaveValue("My edited words");
});

test("a box that closes takes its place away, not its drafts (AC-028c)", async ({
  readyExtension,
  context,
}) => {
  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await draftFor(page, 1);
  await page.evaluate(() =>
    document.querySelectorAll("article")[1]?.querySelector("form")?.remove(),
  );
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await expect(draftIn(page)).toHaveValue(DRAFTS.insight);
  await button(page, "Insert").click();
  await expect(cardIn(page).getByText(/Open the comment box on this post first/)).toBeVisible();
});

test("E14 goes on in Chrome's side panel with the same text, and nothing is sent (AC-031e)", async ({
  readyExtension,
  context,
  extensionId,
  provider,
}) => {
  await readyExtension(IN_PAGE);
  provider.use({ kind: "error", code: "E14" });
  // Opened first, so that the panel stands beside the post and not beside this page.
  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/data`);
  const page = await openLinkedIn({ context }, "single-post");
  await openCard(page);
  await button(page, "Draft comments").click();
  await expect(cardIn(page).getByRole("alert")).toContainText("This text is too long for");
  await button(page, "Edit in side panel").click();

  await expect.poll(() => realPanelText(app)).toContain("A made-up post.");
  expect(provider.requests()).toHaveLength(1);
});

test("a way to the settings opens them at the provider that failed (RS-23)", async ({
  readyExtension,
  context,
  provider,
}) => {
  await readyExtension(IN_PAGE);
  provider.use({ kind: "error", code: "E1" });
  const page = await openLinkedIn({ context }, "single-post");
  await openCard(page);
  await button(page, "Draft comments").click();
  await button(page, "Check key").click();
  // Luddy uses a tab of its own again if there is one.
  const isThere = (one: Page) => one.url().endsWith("/app.html#/providers/openai");
  await expect.poll(() => context.pages().filter(isThere).length).toBe(1);
});
