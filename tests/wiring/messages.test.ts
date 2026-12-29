/** Messages through the worker as `background.ts` wires it. Only Chrome is made up. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import background from "@/entrypoints/background";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { accessEvents, noScripts } from "../setup/chrome-in-page";
import { useEmptyDatabase } from "../setup/indexed-db";
import { createFakeSessionArea } from "../setup/session-area";

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  answer: (value: unknown) => void,
) => void;

const FEED = "https://www.linkedin.com/feed/";
const message = vi.fn<(listener: Listener) => void>();
const menu = vi.fn<(listener: (info: object, tab: object) => void) => void>();
const sendMessage = vi.fn(() => Promise.resolve());
const openPanel = vi.fn(() => Promise.resolve());
const removeAccess = vi.fn<(origins: object) => Promise<boolean>>();
const createTab = vi.fn(() => Promise.resolve({}));
/** Chrome names the address only of a site that Luddy has access to. */
const getTab = vi.fn<(tabId: number) => Promise<{ url?: string }>>();
const noWrite = () => Promise.resolve();

const extensionPage = (page: string) =>
  ({
    id: "luddy",
    origin: "chrome-extension://luddy",
    url: `chrome-extension://luddy/${page}`,
    frameId: 0,
  }) as chrome.runtime.MessageSender;
const APP = {
  ...extensionPage("app.html"),
  tab: { id: 1, url: "chrome-extension://luddy/app.html" },
};
const PANEL = extensionPage("sidepanel.html");
const linkedIn = (url: string) =>
  ({
    id: "luddy",
    origin: "https://www.linkedin.com",
    url,
    frameId: 0,
    tab: { id: 7, url },
  }) as chrome.runtime.MessageSender;

const say = (sender: object, type: string, fields: object = {}) =>
  new Promise<Record<string, unknown>>((resolve) => {
    message.mock.lastCall?.[0](
      { v: 1, type, ...fields },
      sender,
      resolve as (value: unknown) => void,
    );
  });
const incomingOf = async (tabId: number) =>
  (await say(PANEL, "workspace.get", { tabId })) as {
    data: { incoming: { source: { text: string; origin: string } | null; tab: string } | null };
  };

const state = () => createStateRepository({ onWrite: noWrite });

beforeEach(async () => {
  vi.clearAllMocks();
  removeAccess.mockResolvedValue(true);
  getTab.mockReset().mockResolvedValue({ url: FEED });
  useEmptyDatabase();
  vi.stubGlobal("chrome", {
    runtime: {
      id: "luddy",
      sendMessage,
      getURL: (path: string) => `chrome-extension://luddy${path}`,
      getContexts: () => Promise.resolve([]),
      getManifest: () => ({ version: "1.0.0", host_permissions: [] }),
      onConnect: { addListener: vi.fn() },
      onMessage: { addListener: message },
      onInstalled: { addListener: vi.fn() },
    },
    contextMenus: { onClicked: { addListener: menu } },
    permissions: { contains: () => Promise.resolve(true), remove: removeAccess, ...accessEvents },
    scripting: noScripts,
    storage: { session: createFakeSessionArea().area },
    tabs: {
      ...{ query: () => Promise.resolve([]), sendMessage: noWrite, create: createTab },
      get: getTab,
    },
    sidePanel: { open: openPanel, setPanelBehavior: noWrite },
  });
  await state().saveConsent({ version: DISCLOSURE_VERSION, agreedAt: "2026-12-24T10:00:00.000Z" });
  await state().updateSettings({ mode: "in-page" });
  void background.main();
});

describe("a selection", () => {
  const click = (info: object) =>
    menu.mock.lastCall?.[0](
      { menuItemId: "use-selection", pageUrl: FEED, selectionText: "A made-up post", ...info },
      { id: 7 },
    );

  it("reaches the panel of its tab, and open panels are told", async () => {
    click({});
    await vi.waitFor(async () => expect((await incomingOf(7)).data.incoming).not.toBeNull());
    expect(openPanel).toHaveBeenCalledExactlyOnceWith({ tabId: 7 });
    expect(sendMessage).toHaveBeenCalledWith({ v: 1, type: "state.changed" });
    expect((await incomingOf(7)).data.incoming?.source?.text).toBe("A made-up post");
    expect((await incomingOf(8)).data.incoming).toBeNull();
  });

  it("from a private page reaches it without the text", async () => {
    click({ pageUrl: "https://www.linkedin.com/messaging/thread/1" });
    await vi.waitFor(async () =>
      expect((await incomingOf(7)).data.incoming).toMatchObject({ source: null }),
    );
  });
});

describe("a page's message", () => {
  const source = {
    origin: "page",
    text: "A made-up post",
    target: null,
    comments: [],
    isShortened: false,
    hasMedia: false,
  };
  const open = (url: string) => say(linkedIn(url), "page.open-panel", { tab: "research", source });

  it("opens the panel with its text at the asked tab, and sends nothing", async () => {
    expect(await open(FEED)).toEqual({ v: 1, ok: true, data: {} });
    expect(openPanel).toHaveBeenCalledExactlyOnceWith({ tabId: 7 });
    expect((await incomingOf(7)).data.incoming).toMatchObject({ tab: "research", source });
  });

  it("is refused on a private page, which does not even open the panel", async () => {
    const answer = await open("https://www.linkedin.com/messaging/");
    expect(answer).toMatchObject({ ok: false, error: { reason: "messaging_page" } });
    expect(openPanel).not.toHaveBeenCalled();
    expect((await incomingOf(7)).data.incoming).toBeNull();
  });

  it("leaves no text without consent", async () => {
    await state().deleteConsent();
    expect(await open(FEED)).toMatchObject({ error: { reason: "consent_missing" } });
    await state().saveConsent({
      version: DISCLOSURE_VERSION,
      agreedAt: "2026-12-24T10:00:00.000Z",
    });
    expect((await incomingOf(7)).data.incoming).toBeNull();
  });

  it("opens the setup, but not again and again", async () => {
    const setup = () => say(linkedIn(FEED), "page.open-setup", { route: "providers/ollama" });
    expect(await setup()).toMatchObject({ ok: true });
    expect(createTab).toHaveBeenCalledExactlyOnceWith({
      url: "chrome-extension://luddy/app.html#/providers/ollama",
    });
    const answers = await Promise.all(Array.from({ length: 20 }, setup));
    expect(answers.at(-1)).toMatchObject({ error: { reason: "rate_limited" } });
    expect(createTab.mock.calls.length).toBeLessThanOrEqual(5);
  });
});

describe("what the panel says about the page beside it (R-024)", () => {
  const pageState = async () => {
    const answer = await say(PANEL, "state.get", { tabId: 7 });
    return (answer as { data: { page: string } }).data.page;
  };
  const report = (page: string) => say(linkedIn(FEED), "page.report", { page });

  it("nothing, until the page has said it", async () => {
    expect(await pageState()).toBe("unknown");
    expect(getTab).toHaveBeenLastCalledWith(7);
  });

  it("what the page has said, and open panels learn of a change", async () => {
    await report("unrecognised");
    expect(await pageState()).toBe("unrecognised");
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ v: 1, type: "state.changed" });
    await report("unrecognised");
    expect(sendMessage).toHaveBeenCalledOnce();
    await report("supported");
    expect(await pageState()).toBe("supported");
    expect(await say(PANEL, "state.get", { tabId: 8 })).toMatchObject({
      data: { page: "unknown" },
    });
  });

  it.each(["/messaging/thread/1", "/sales/inbox/2", "/talent/inbox"])(
    "private messages at %s, whatever the page says",
    async (path) => {
      await report("supported");
      getTab.mockResolvedValue({ url: `https://www.linkedin.com${path}` });
      expect(await pageState()).toBe("messaging");
    },
  );

  it.each([
    ["another site", () => Promise.resolve({ url: "https://example.com/messaging/" })],
    ["a site without access", () => Promise.resolve({})],
    ["a tab that is gone", () => Promise.reject(new Error("No tab with id: 7."))],
  ])("nothing about %s", async (_name, tab) => {
    await report("unrecognised");
    getTab.mockImplementation(tab);
    expect(await pageState()).toBe("unknown");
  });

  it("nothing in side-panel-only mode, or without consent: the address is not even asked for", async () => {
    await report("unrecognised");
    await state().updateSettings({ mode: "side-panel" });
    expect(await pageState()).toBe("unknown");
    await state().updateSettings({ mode: "in-page" });
    await state().deleteConsent();
    expect(await pageState()).toBe("unknown");
    expect(getTab).not.toHaveBeenCalled();
  });
});

describe("the AI in use", () => {
  const ORIGINS = { openai: "https://api.openai.com", anthropic: "https://api.anthropic.com" };
  beforeEach(async () => {
    const vault = createVault({ session: chrome.storage.session, onWrite: noWrite });
    for (const type of ["openai", "anthropic"] as const) {
      await state().saveProvider({
        type,
        model: `model-${type}`,
        baseUrl: ORIGINS[type],
        jsonMode: "schema",
        lastTestedAt: null,
      });
      await vault.putSecret(`provider:${type}`, {
        value: `made-up-words-for-${type}`,
        origin: ORIGINS[type],
        keyMode: "stored",
      });
    }
    await state().updateSettings({ activeProvider: "openai", searchSource: "native" });
  });
  const lines = async () => {
    const answer = (await say(PANEL, "state.get", { tabId: 7 })) as {
      data: { destination: { draftText: string; researchText: string } | null };
    };
    return answer.data.destination;
  };

  it("changes in both lines at once, and the screens are told", async () => {
    expect((await lines())?.draftText).toContain("OpenAI, model-openai");
    sendMessage.mockClear();
    const answer = await say(APP, "settings.use-provider", { provider: "anthropic" });
    expect(answer).toMatchObject({ ok: true });
    expect(await lines()).toMatchObject({
      draftText: "Sends to Anthropic, model-anthropic.",
      researchText: "Sends to Anthropic, model-anthropic, including its web search.",
    });
    expect(sendMessage).toHaveBeenCalledWith({ v: 1, type: "state.changed" });
  });

  it("can be removed with its key and its access, and then nothing can be sent", async () => {
    const answer = await say(APP, "settings.remove-provider", { provider: "openai" });
    expect(answer).toMatchObject({ ok: true });
    expect(await lines()).toBeNull();
    expect(removeAccess).toHaveBeenCalledExactlyOnceWith({
      origins: ["https://api.openai.com/*"],
    });
    const settings = await say(APP, "settings.get");
    expect(JSON.stringify(settings)).not.toContain("model-openai");
    expect(JSON.stringify(settings)).toContain("model-anthropic");
  });
});
