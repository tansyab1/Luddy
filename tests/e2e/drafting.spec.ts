/** Work on drafts in the panel: reply, text that comes from a page, another version, and the ways back. */
import type { Page, Worker } from "@playwright/test";
import { DRAFTS, madeUpAnswer, requestName } from "../mock-provider/answers";
import { LINKEDIN_ORIGIN } from "./support/hosts";
import { expectFitAndAccessible, openPanelPage, PANEL_WIDTHS } from "./support/screens";
import { expect, test } from "./support/setup";

const POST = "Small teams ship more often.";
const SHORTER = "Fewer handovers explain it: whoever hears the problem also fixes it.";
const ANSWER = { kind: "success", content: madeUpAnswer } as const;

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const draftIn = (page: Page, label: string) =>
  page.getByRole("textbox", { name: `Draft: ${label}` });
const draft = async (page: Page) => {
  await page.getByLabel("Post text").fill(POST);
  await button(page, "Draft comments").click();
  await expect(draftIn(page, "Add insight")).toBeVisible();
};

/** Chrome's own events. A test cannot click in the right-click menu. */
type Dispatched = Readonly<{ dispatch: (...values: unknown[]) => void }>;
const useSelection = (worker: Worker, address: string, selectionText: string) =>
  worker.evaluate(
    async ([pageUrl, text]) => {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const click = { menuItemId: "use-selection", pageUrl, selectionText: text };
      const clicked = chrome.contextMenus.onClicked as unknown as Dispatched;
      clicked.dispatch(click, { ...tab, url: pageUrl });
    },
    [address, selectionText] as const,
  );

test.beforeEach(({ provider }) => {
  provider.use(ANSWER);
});

test("shorter, another tone, undo and copy, by keyboard", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const panel = await openPanelPage(context, extensionId);
  await draft(panel);
  await button(panel, "Shorter").focus();
  await panel.keyboard.press("Enter");
  await expect(draftIn(panel, "Add insight")).toHaveValue(SHORTER);
  await expect(panel.getByText("Shortened.")).toBeVisible();
  await expect(button(panel, "Shorter")).toBeFocused();
  await button(panel, "Undo").press("Enter");
  await expect(draftIn(panel, "Add insight")).toHaveValue(DRAFTS.insight);
  await expect(draftIn(panel, "Add insight")).toBeFocused();

  await button(panel, "Change tone").press("Enter");
  await expect(panel.getByRole("radio", { name: "Warmer" })).toBeFocused();
  await panel.keyboard.press("Escape");
  await expect(button(panel, "Change tone")).toBeFocused();
  await panel.keyboard.press("Enter");
  // Radix moves the focus a moment after the key goes down, and chooses only while it is down.
  await panel.keyboard.press("ArrowDown", { delay: 100 });
  await expect(panel.getByRole("radio", { name: "More direct" })).toBeChecked();
  await button(panel, "Apply").press("Enter");
  await expect(panel.getByText("Tone changed.")).toBeVisible();

  const names = provider.requests().map(requestName);
  expect(names.filter((name) => name !== "unknown" && name !== "connection_test")).toEqual([
    "drafts",
    "draft",
    "draft",
  ]);
});

test("a changed draft survives the panel and is not replaced without a question", async ({
  context,
  extensionId,
  readyExtension,
}) => {
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const panel = await openPanelPage(context, extensionId);
  await draft(panel);
  await button(panel, "Shorter").click();
  await expect(draftIn(panel, "Add insight")).toHaveValue(SHORTER);
  await panel.reload();
  await expect(draftIn(panel, "Add insight")).toHaveValue(SHORTER);

  await button(panel, "New drafts").press("Enter");
  await expect(button(panel, "Keep editing")).toBeVisible();
  await panel.keyboard.press("Escape");
  await expect(button(panel, "New drafts")).toBeFocused();
  await expect(draftIn(panel, "Add insight")).toHaveValue(SHORTER);
  await panel.keyboard.press("Enter");
  await button(panel, "Replace edits").click();
  await expect(draftIn(panel, "Add insight")).toHaveValue(DRAFTS.insight);

  await button(panel, "Discard").press("Enter");
  await button(panel, "Discard drafts").click();
  await expect(panel.getByRole("heading", { level: 3 })).toHaveCount(0);
  await expect(panel.getByLabel("Post text")).toBeFocused();
  await panel.reload();
  await expect(panel.getByLabel("Post text")).toHaveValue("");
});

test("a gap is shown, and copying asks first", async ({ context, extensionId, readyExtension }) => {
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const panel = await openPanelPage(context, extensionId);
  await draft(panel);
  await panel.getByRole("button", { name: "Offer a counterpoint" }).click();
  await button(panel, "Copy").press("Enter");
  await button(panel, "Fill it in").click();
  await panel.keyboard.type("Mine.");
  await expect(draftIn(panel, "Offer a counterpoint")).toHaveValue(
    DRAFTS.counterpoint.replace("[your own example]", "Mine."),
  );
});

test("a reply, with a long text that is shortened only after the notice", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const panel = await openPanelPage(context, extensionId);
  await panel.getByRole("radio", { name: "Reply" }).check();
  await panel.getByLabel("Post text").fill(`${"Long words. ".repeat(3_000)}THE-END`);
  await button(panel, "Draft replies").click();
  await expect(panel.locator("textarea[aria-invalid=true]")).toBeFocused();
  await panel.locator("textarea[aria-invalid=true]").fill("THE-COMMENT is kept whole.");
  await expectFitAndAccessible(panel, PANEL_WIDTHS, "a reply to a long text");
  await button(panel, "Draft replies").click();
  await expect(panel.getByRole("heading", { name: /^Drafts for “THE-COMMENT/ })).toBeFocused();
  const sent = JSON.stringify(provider.requests().at(-1)?.body);
  expect(sent).toContain("THE-COMMENT is kept whole.");
  expect(sent).not.toContain("THE-END");
});

test("a selection reaches the panel, one from private messages does not", async ({
  context,
  extensionId,
  worker,
  provider,
  readyExtension,
}) => {
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const before = provider.requests().length;
  const panel = await openPanelPage(context, extensionId);
  await expect(panel.getByLabel("Post text")).toBeVisible();
  await useSelection(worker, `${LINKEDIN_ORIGIN}/feed/`, "Selected in the feed");
  await expect(panel.getByLabel("Post text")).toHaveValue("Selected in the feed");
  await useSelection(worker, `${LINKEDIN_ORIGIN}/messaging/thread/1/`, "PRIVATE-WORDS");
  await expect(
    panel
      .getByRole("status")
      .or(panel.getByText(/private|messages/i))
      .first(),
  ).toBeVisible();
  const stored = await worker.evaluate(async () =>
    JSON.stringify([await chrome.storage.session.get(), await chrome.storage.local.get()]),
  );
  expect(stored).not.toContain("PRIVATE-WORDS");
  await expect(panel.locator("body")).not.toContainText("PRIVATE-WORDS");
  expect(provider.requests().length).toBe(before);
});

test("a page can open the setup once, not again and again", async ({
  context,
  extensionId,
  worker,
}) => {
  const setups = () => context.pages().filter((page) => page.url().includes("/app.html")).length;
  await expect.poll(setups).toBe(1);
  const answers = await worker.evaluate(
    async ([id, origin]) => {
      const { id: tabId } = await chrome.tabs.create({ url: "about:blank" });
      const sender = {
        ...{ id, origin, url: `${origin}/feed/`, frameId: 0, documentLifecycle: "active" },
        tab: { id: tabId, url: `${origin}/feed/` },
      };
      const message = { v: 1, type: "page.open-setup", route: "consent" };
      const received = chrome.runtime.onMessage as unknown as Dispatched;
      const ask = () =>
        new Promise<{ ok: boolean }>((resolve) => received.dispatch(message, sender, resolve));
      const all: boolean[] = [];
      for (let count = 0; count < 8; count += 1) all.push((await ask()).ok);
      return all;
    },
    [extensionId, LINKEDIN_ORIGIN] as const,
  );
  expect(answers).toEqual([true, true, true, true, true, false, false, false]);
  expect(setups()).toBe(1);
});

// axe looks from a tab of its own, and the panel then forgets which row and question were open.
const STATES: Readonly<Record<string, (panel: Page) => Promise<void>>> = {
  "a shortened draft": async (panel) => {
    await button(panel, "Shorter").click();
    await expect(panel.getByText("Shortened.")).toBeVisible();
  },
  "the choice of a tone": async (panel) => {
    await button(panel, "Change tone").click();
    await expect(panel.getByRole("radio", { name: "Warmer" })).toBeFocused();
  },
  "the question about edits": async (panel) => {
    await draftIn(panel, "Add insight").fill("Mine");
    await button(panel, "New drafts").click();
    await expect(button(panel, "Keep editing")).toBeVisible();
  },
  "the question about discarding": async (panel) => {
    await button(panel, "Discard").click();
    await expect(button(panel, "Discard drafts")).toBeVisible();
  },
  "the question about a gap": async (panel) => {
    await panel.getByRole("button", { name: "Offer a counterpoint" }).click();
    await button(panel, "Copy").click();
    await expect(button(panel, "Fill it in")).toBeVisible();
  },
};
for (const [name, reach] of Object.entries(STATES)) {
  test(`fits and is accessible: ${name}`, async ({ context, extensionId, readyExtension }) => {
    await readyExtension({ mode: "side-panel", provider: "openai" });
    const panel = await openPanelPage(context, extensionId);
    await draft(panel);
    await reach(panel);
    await expectFitAndAccessible(panel, PANEL_WIDTHS, name);
  });
}
