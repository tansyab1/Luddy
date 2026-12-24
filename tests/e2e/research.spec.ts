/** J3 in the real extension with the mock: research with each kind of search, and its ends. */
import type { Page } from "@playwright/test";
import { ANALYSIS, madeUpAnswer, requestName } from "../mock-provider/answers";
import type { MockProvider } from "../mock-provider/server";
import { expectFitAndAccessible, openPanelPage, PANEL_WIDTHS } from "./support/screens";
import { expect, type Setup, test } from "./support/setup";

const POST = ANALYSIS.claims.map(({ text }) => text).join(" ");
const PAGE = { url: "https://news.example/a", title: "A page", date: "2025-04-30" };
const ANSWER = { kind: "success", content: madeUpAnswer, sources: [PAGE] } as const;
const OPENAI = { mode: "side-panel", provider: "openai", search: "native" } as const;
const FIVE = ["analysis", "comparison", "comparison", "search", "search"];

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const verdicts = (page: Page) => page.getByRole("heading", { level: 4 });
const openResearch = async (panel: Page) => {
  await panel.getByRole("tab", { name: "Research" }).click();
  await panel.getByLabel("Post text").fill(POST);
};
const start = async (panel: Page) => {
  await openResearch(panel);
  await button(panel, "Research this text").click();
};
const startSearch = async (panel: Page) => {
  await start(panel);
  await button(panel, "Search and check").click();
};
const isSearch = ({ path, body }: { path: string; body: unknown }) =>
  path === "/search" || (typeof body === "object" && body !== null && "tools" in body);
/** Which requests Luddy sent, in the order of the alphabet: claims are checked side by side. */
const sentTo = (provider: MockProvider) =>
  provider
    .requests()
    .map((one) => (isSearch(one) ? "search" : requestName(one)))
    .sort();

test.beforeEach(({ provider }) => {
  provider.use(ANSWER);
});

for (const [name, label] of [
  ["openai", "OpenAI"],
  ["anthropic", "Anthropic"],
] as const) {
  test(`${label}'s own search: the notice, then verdicts with sources (AC-030b)`, async ({
    context,
    extensionId,
    provider,
    readyExtension,
  }) => {
    await readyExtension({ ...OPENAI, provider: name });
    const panel = await openPanelPage(context, extensionId);
    await start(panel);
    await expect(panel.getByText("Before the first search.")).toBeFocused();
    await expect(panel.getByText(`send them to ${label}.`)).toBeVisible();
    expect(provider.requests()).toEqual([]);
    await button(panel, "Search and check").click();

    await expect(verdicts(panel)).toHaveText(["Claim 1: Supported", "Claim 2: Supported"]);
    await expect(panel.getByText("2 claims: 2 supported").last()).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Summary" })).toBeFocused();
    const link = panel.getByRole("link", { name: /^A page/ }).first();
    await expect(link).toHaveAttribute("href", PAGE.url);
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(sentTo(provider)).toEqual(FIVE);
    expect(new Set(provider.requests().map(({ format }) => format))).toEqual(new Set([name]));
  });
}

test("a verdict on OpenAI's own words says so, one on quotes of a page does not", async ({
  context,
  extensionId,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const panel = await openPanelPage(context, extensionId);
  await startSearch(panel);
  await expect(verdicts(panel)).toHaveCount(2);
  await expect(panel.getByText(/^Based on OpenAI's summary of these pages\./)).toHaveCount(2);
});

test("a search service gets the queries, and the AI gets no search", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension({ ...OPENAI, search: "tavily" });
  const panel = await openPanelPage(context, extensionId);
  await start(panel);
  await expect(
    panel.getByText("Checking one post can take up to 6 AI requests and 5 searches."),
  ).toBeVisible();
  await button(panel, "Search and check").click();

  await expect(verdicts(panel)).toHaveText(["Claim 1: Supported", "Claim 2: Supported"]);
  await expect(panel.getByText("Apr 30, 2025").first()).toBeVisible();
  await expect(panel.getByText("This check used 3 AI requests and 2 searches.")).toBeVisible();
  expect(sentTo(provider)).toEqual(FIVE);
  const searches = provider.requests().filter(({ format }) => format === "tavily");
  expect(searches.map(({ body }) => (body as { query: string }).query).sort()).toEqual(
    ANALYSIS.claims.map(({ query }) => query).sort(),
  );
  // The service never sees the post, and the AI is never given a search of its own.
  expect(JSON.stringify(searches)).not.toContain(POST);
  const others = provider.requests().filter((one) => !searches.includes(one));
  expect(others.some(isSearch)).toBe(false);
});

test("claims only: one request, no word of a verdict, and the way to a search", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension({ mode: "side-panel", provider: "gemini" });
  const panel = await openPanelPage(context, extensionId);
  await start(panel);

  await expect(verdicts(panel)).toHaveText(["Claim 1: Not verified", "Claim 2: Not verified"]);
  await expect(panel.locator("main, body").first()).not.toContainText(
    /supported|disputed|insufficient|mixed evidence/i,
  );
  await expect(panel.getByRole("link", { name: /^A page/ })).toHaveCount(0);
  expect(sentTo(provider)).toEqual(["analysis"]);
  const settings = context.waitForEvent("page");
  await button(panel, "Add a search source").click();
  await expect((await settings).getByRole("heading", { level: 1 })).toHaveText(/search/i);
});

test("the notice can be answered with a list of claims, and comes again", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const panel = await openPanelPage(context, extensionId);
  await start(panel);
  await button(panel, "List claims only").click();
  await expect(verdicts(panel)).toHaveText(["Claim 1: Not verified", "Claim 2: Not verified"]);
  expect(sentTo(provider)).toEqual(["analysis"]);

  await button(panel, "Research again").click();
  await expect(panel.getByText("Before the first search.")).toBeFocused();
  expect(provider.requests()).toHaveLength(1);
});

test("nothing is sent while results are shown, also after a look at the drafts", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  const panel = await openPanelPage(context, extensionId);
  await startSearch(panel);
  await expect(verdicts(panel)).toHaveCount(2);
  await panel.getByRole("tab", { name: "Draft" }).click();
  await expect(panel.getByLabel("Post text")).toHaveValue(POST);
  await panel.getByRole("tab", { name: "Research" }).click();
  await panel.reload();
  await panel.getByRole("tab", { name: "Research" }).click();
  await expect(verdicts(panel)).toHaveCount(2);

  expect(sentTo(provider)).toEqual(FIVE);
});

test("Cancel ends every request and keeps what was found", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension(OPENAI);
  provider.use(ANSWER, { kind: "never" });
  const panel = await openPanelPage(context, extensionId);
  await startSearch(panel);
  await expect.poll(() => provider.requests().length).toBeGreaterThan(1);
  await expect(panel.getByText("Searching for sources").first()).toBeAttached();
  await expect(button(panel, "Cancel")).toBeFocused();
  await panel.keyboard.press("Enter");

  await expect(panel.getByText("Stopped at claim 1 of 2.")).toBeVisible();
  await expect(panel.getByText(ANALYSIS.summary)).toBeVisible();
  await expect(panel.getByLabel("Post text")).toHaveValue(POST);
  await expect.poll(() => provider.requests().filter(({ end }) => end === "open")).toEqual([]);
});

test("a claim that was not reached can be checked alone", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension({ ...OPENAI, search: "tavily" });
  // The analysis, both searches and one comparison work.
  provider.use(ANSWER, ANSWER, ANSWER, ANSWER, { kind: "error", code: "E7" });
  const panel = await openPanelPage(context, extensionId);
  await startSearch(panel);
  await expect(verdicts(panel).filter({ hasText: "Not checked" })).toHaveCount(1);
  await expect(button(panel, "Try again")).toHaveCount(0);
  const before = provider.requests().length;
  provider.use(ANSWER);
  await button(panel, "Check this claim").click();

  await expect(verdicts(panel)).toHaveText(["Claim 1: Supported", "Claim 2: Supported"]);
  expect(provider.requests().length - before).toBe(2);
});

type State = Readonly<{ panel: Page; provider: MockProvider }>;
type Case = Readonly<{ setup?: Setup; reach: (state: State) => Promise<void> }>;
const done = async (panel: Page) => {
  await startSearch(panel);
  await expect(verdicts(panel)).toHaveCount(2);
};
const STATES: Readonly<Record<string, Case>> = {
  empty: {
    reach: async ({ panel }) => {
      await panel.getByRole("tab", { name: "Research" }).click();
      await expect(panel.getByText("Check a post")).toBeVisible();
    },
  },
  notice: {
    reach: async ({ panel }) => {
      await start(panel);
      await expect(panel.getByText("Before the first search.")).toBeFocused();
    },
  },
  loading: {
    reach: async ({ panel, provider }) => {
      provider.use(ANSWER, { kind: "never" });
      await startSearch(panel);
      await expect(panel.getByText("Searching for sources").first()).toBeAttached();
    },
  },
  results: { reach: ({ panel }) => done(panel) },
  "claims only": {
    setup: { mode: "side-panel", provider: "gemini" },
    reach: async ({ panel }) => {
      await start(panel);
      await expect(verdicts(panel)).toHaveCount(2);
    },
  },
  error: {
    reach: async ({ panel, provider }) => {
      provider.use({ kind: "error", code: "E1" });
      await startSearch(panel);
      await expect(panel.getByRole("alert")).toContainText("OpenAI did not accept your key.");
    },
  },
  "insufficient evidence": {
    reach: async ({ panel, provider }) => {
      provider.use({ ...ANSWER, sources: [] });
      await startSearch(panel);
      await expect(verdicts(panel).first()).toHaveText("Claim 1: Insufficient evidence");
    },
  },
};
for (const [name, { setup = OPENAI, reach }] of Object.entries(STATES)) {
  test(
    `SP2 ${name} fits and is accessible`,
    { tag: "@a11y" },
    async ({ context, extensionId, provider, readyExtension }) => {
      await readyExtension(setup);
      const panel = await openPanelPage(context, extensionId);
      await reach({ panel, provider });
      await expectFitAndAccessible(panel, PANEL_WIDTHS, `SP2 ${name}`);
    },
  );
}
