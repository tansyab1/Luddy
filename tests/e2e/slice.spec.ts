/** The first usable Luddy: from the install to a copied draft, in the real extension with the mock. */
import type { Page } from "@playwright/test";
import type { MockProvider } from "../mock-provider/server";
import { DRAFTS, madeUpAnswer, requestName } from "../mock-provider/answers";
import { LINKEDIN_ORIGIN } from "./support/hosts";
import {
  expectFitAndAccessible,
  installTab,
  openPanelPage,
  PAGE_WIDTHS,
  PANEL_WIDTHS,
} from "./support/screens";
import { expect, MADE_UP_KEY, test } from "./support/setup";

const AGREE = "I am 18 or older and I agree";
const LABELS = ["Add insight", "Ask a question", "Offer a counterpoint"];
const POST =
  "Small teams ship more often. In our last survey, teams with fewer than ten people released twice as often as larger ones.";
const ANSWER = { kind: "success", content: madeUpAnswer } as const;

const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const postText = (page: Page) => page.getByLabel("Post text");
const draftIn = (page: Page, label: string) =>
  page.getByRole("textbox", { name: `Draft: ${label}` });
const drafts = (page: Page) => page.getByRole("heading", { level: 3 });
const startDrafting = async (page: Page, text = POST) => {
  await postText(page).fill(text);
  await press(page, "Draft comments");
};

test("install, agree, side panel only, connect, paste, three drafts, copy", async ({
  context,
  extensionId,
  provider,
}) => {
  provider.use(ANSWER);
  const feed = await context.newPage();
  await feed.goto(`${LINKEDIN_ORIGIN}/feed/`);
  const pageBefore = await feed.content();

  const setup = await installTab(context);
  await press(setup, AGREE);
  await setup.getByRole("radio", { name: "Side panel only" }).check();
  await press(setup, "Continue");
  await setup.getByRole("radio", { name: "OpenAI", exact: true }).check();
  await setup.getByLabel("API key").and(setup.locator("input")).fill(MADE_UP_KEY);
  await press(setup, "Test connection");
  await press(setup, "Continue");
  await expect(h1(setup)).toHaveText("How should drafts sound?");
  await press(setup, "Skip");
  await expect(h1(setup)).toHaveText("Luddy is ready.");
  await expect(h1(setup)).toBeFocused();
  await expect(setup.getByRole("listitem")).toHaveCount(3);

  const panel = await openPanelPage(context, extensionId);
  await startDrafting(panel);
  await expect(drafts(panel)).toHaveText(LABELS);
  await expect(panel.getByRole("heading", { name: /^Drafts for “Small teams/ })).toBeFocused();
  await expect(draftIn(panel, "Add insight")).toHaveValue(DRAFTS.insight);
  await draftIn(panel, "Add insight").press("ControlOrMeta+End");
  await draftIn(panel, "Add insight").pressSequentially(" My own words.");
  await press(panel, "Copy");
  await expect(panel.getByText("Copied. Paste it into LinkedIn's comment box.")).toBeVisible();

  expect(await feed.content()).toBe(pageBefore);
  await feed.bringToFront();
  const commentBox = feed.getByRole("textbox", { name: "Add a comment" }).first();
  await commentBox.click();
  await feed.keyboard.press("ControlOrMeta+V");
  await expect(commentBox).toHaveText(`${DRAFTS.insight} My own words.`);
  expect(provider.requests().map(requestName)).toEqual(["connection_test", "drafts"]);
});

test("Not now: nothing works, and nothing is sent", async ({ context, extensionId, provider }) => {
  const setup = await installTab(context);
  await press(setup, "Not now");
  const panel = await openPanelPage(context, extensionId);
  await expect(panel.getByRole("heading", { name: "Luddy is off." })).toBeVisible();
  await expect(postText(panel)).toHaveCount(0);

  // Also not past the screen: with the messages that a set up Luddy would send.
  const answers = await panel.evaluate(async (text) => {
    const source = {
      origin: "pasted",
      text,
      target: null,
      comments: [],
      isShortened: false,
      hasMedia: false,
    };
    const job = new Promise<unknown>((resolve) => {
      const port = chrome.runtime.connect({ name: "job" });
      port.onMessage.addListener(resolve);
      port.postMessage({
        v: 1,
        requestId: "request-1",
        destinationId: "made-up",
        tabId: 1,
        kind: "draft",
        task: "comment",
        source,
      });
    });
    const message = chrome.runtime.sendMessage<object, unknown>({
      v: 1,
      type: "workspace.get",
      tabId: 1,
    });
    return Promise.all([job, message]);
  }, POST);

  const error = { code: "policy", reason: "consent_missing" };
  expect(answers).toEqual([
    { v: 1, requestId: "request-1", type: "error", error },
    { v: 1, ok: false, error },
  ]);
  expect(provider.requests()).toEqual([]);
});

test("the drafts are written and shown in Chrome's real side panel", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  provider.use(ANSWER);
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/data`);
  await app.evaluate(async () => {
    const { id } = await chrome.windows.getCurrent();
    await chrome.sidePanel.open({ windowId: id ?? -1 });
  });
  /** Playwright cannot click in the real panel, so a page of the same extension reaches into it. */
  const inPanel = (text: string) =>
    app.evaluate((post) => {
      const panel = chrome.extension
        .getViews()
        .find(({ location }) => location.pathname === "/sidepanel.html");
      const root = panel?.document;
      const field = root?.querySelector("textarea");
      const buttons = [...(root?.querySelectorAll("button") ?? [])];
      const start = buttons.find(({ textContent }) => textContent === "Draft comments");
      if (field && start && field.value === "") {
        // React listens to the setter of the element, so the one of the prototype is used.
        const value = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
        value?.set?.call(field, post);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      } else if (field?.value === post) start?.click();
      return [...(root?.querySelectorAll("h3") ?? [])].map(({ textContent }) => textContent);
    }, text);

  await expect.poll(() => inPanel(POST)).toEqual(LABELS);
  expect(provider.requests().map(requestName)).toEqual(["drafts"]);
});

test("Cancel closes the request, and the text stays", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  provider.use({ kind: "never" });
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const panel = await openPanelPage(context, extensionId);
  await startDrafting(panel);
  await expect(panel.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expect.poll(() => provider.requests().length).toBe(1);
  await panel.keyboard.press("Enter");

  await expect.poll(() => provider.requests()[0]?.end).toBe("closed-by-client");
  await expect(panel.getByRole("button", { name: "Draft comments" })).toBeFocused();
  await expect(postText(panel)).toHaveValue(POST);
});

test("drafts and edits are there again after the panel was closed", async ({
  context,
  extensionId,
  provider,
  readyExtension,
}) => {
  provider.use(ANSWER);
  await readyExtension({ mode: "side-panel", provider: "openai" });
  const panel = await openPanelPage(context, extensionId);
  await startDrafting(panel);
  await draftIn(panel, "Add insight").fill("My own words.");
  const saved = () =>
    panel.evaluate(async () => JSON.stringify(await chrome.storage.session.get(null)));
  await expect.poll(saved).toContain("My own words.");
  await panel.reload();

  await expect(drafts(panel)).toHaveText(LABELS);
  await expect(draftIn(panel, "Add insight")).toHaveValue("My own words.");
  expect(provider.requests()).toHaveLength(1);
});

type SetupStep = (page: Page) => Promise<void>;
const mode: SetupStep = async (page) => {
  await press(page, AGREE);
  await expect(h1(page)).toHaveText("Where should Luddy appear?");
};
const connect: SetupStep = async (page) => {
  await mode(page);
  await page.getByRole("radio", { name: "Side panel only" }).check();
  await press(page, "Continue");
  await expect(h1(page)).toHaveText("Connect an AI");
};
const finishWithoutAi: SetupStep = async (page) => {
  await connect(page);
  // Without an AI the last step says so.
  await page.evaluate(() => (window.location.hash = "#/finish"));
  await press(page, "Skip");
  await expect(h1(page)).toHaveText("One step left: connect an AI.");
};
const voice: SetupStep = async (page) => {
  await finishWithoutAi(page);
  await press(page, "Connect an AI");
  await page.getByRole("radio", { name: "OpenAI", exact: true }).check();
  await page.getByLabel("API key").and(page.locator("input")).fill(MADE_UP_KEY);
  await press(page, "Test connection");
  await press(page, "Continue");
  await expect(page.getByLabel("Expertise")).toBeVisible();
};
const finish: SetupStep = async (page) => {
  await voice(page);
  await press(page, "Skip");
  await expect(h1(page)).toHaveText("Luddy is ready.");
};
/** How each step of the setup is reached. One test each: all in one take too long on a busy machine. */
const SETUP_STEPS: Readonly<Record<string, SetupStep>> = {
  OB1: () => Promise.resolve(),
  OB2: mode,
  OB3: connect,
  "OB4 without an AI": finishWithoutAi,
  "OB4 with the voice": voice,
  "OB4 at the end": finish,
};
for (const [name, reach] of Object.entries(SETUP_STEPS)) {
  test(`${name} fits and is accessible`, { tag: "@a11y" }, async ({ context, provider }) => {
    provider.use(ANSWER);
    const page = await installTab(context);
    await reach(page);
    await expectFitAndAccessible(page, PAGE_WIDTHS, name);
  });
}

type State = Readonly<{ panel: Page; provider: MockProvider; setUp: () => Promise<void> }>;
const empty = async ({ panel, setUp }: State) => {
  await setUp();
  await expect(postText(panel)).toBeVisible();
};
const loading = async (state: State) => {
  await empty(state);
  state.provider.use({ kind: "never" }, { kind: "error", code: "E7" }, ANSWER);
  await startDrafting(state.panel);
  await expect(state.panel.getByRole("listitem")).toHaveCount(3);
};
const failed = async (state: State) => {
  await loading(state);
  await press(state.panel, "Cancel");
  await press(state.panel, "Draft comments");
  await expect(state.panel.getByRole("alert")).toContainText("OpenAI asks you to slow down.");
};
/** How each state is reached, in a panel that was opened before the setup. */
const PANEL_STATES: Readonly<Record<string, (state: State) => Promise<void>>> = {
  SP3: () => Promise.resolve(),
  "SP1 empty": empty,
  "SP1 without text": async (state) => {
    await empty(state);
    await press(state.panel, "Draft comments");
    await expect(postText(state.panel)).toBeFocused();
  },
  "SP1 loading": loading,
  "SP1 error": failed,
  "SP1 drafts": async (state) => {
    await failed(state);
    await press(state.panel, "Try again");
    await expect(drafts(state.panel)).toHaveCount(3);
    await press(state.panel, "Copy");
  },
};
for (const [name, reach] of Object.entries(PANEL_STATES)) {
  test(
    `${name} fits and is accessible`,
    { tag: "@a11y" },
    async ({ context, extensionId, provider, readyExtension }) => {
      const panel = await openPanelPage(context, extensionId);
      await expect(panel.getByRole("heading", { name: "Luddy is off." })).toBeVisible();
      const setUp = () => readyExtension({ mode: "side-panel", provider: "openai" });
      await reach({ panel, provider, setUp });
      await expectFitAndAccessible(panel, PANEL_WIDTHS, name);
    },
  );
}
