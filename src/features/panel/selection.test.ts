import { beforeEach, describe, expect, it, vi } from "vitest";
import { PASTED_TEXT_MAX_CHARS } from "@/shared/config/limits";
import type { Workspace } from "@/shared/messaging/contracts";
import { createSessionStore } from "@/shared/storage/session-store";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import { createSelectionMenu, registerSelectionMenu, SELECTION_MENU_ID } from "./selection";

const TAB_ID = 7;
const FEED = "https://www.linkedin.com/feed/";
const OFF_NOTICE = { tab: "draft", source: null };

type Click = Partial<chrome.contextMenus.OnClickData>;

/** As Chrome 116 sends it for a selection in the main frame. */
const recorded = (change: Click = {}): chrome.contextMenus.OnClickData => ({
  editable: false,
  frameId: 0,
  menuItemId: SELECTION_MENU_ID,
  pageUrl: FEED,
  selectionText: "Remote work raises output.",
  ...change,
});

function setUp({
  consent = "given",
  mode = "side-panel",
  hasInPage = true,
}: {
  consent?: string;
  mode?: string | null;
  hasInPage?: boolean;
} = {}) {
  const calls: string[] = [];
  const onIncoming = vi.fn(() => Promise.resolve());
  const session = createSessionStore(createFakeSessionArea().area, { onIncoming });
  const logger = { log: vi.fn(() => Promise.resolve()) };
  const openPanel = vi.fn(() => {
    calls.push("open");
    return Promise.resolve();
  });
  const state = {
    consentStatus: vi.fn(() => {
      calls.push("consent");
      return Promise.resolve(consent);
    }),
    readSettings: vi.fn(() =>
      Promise.resolve(
        mode === "broken" ? { status: "unreadable" } : { status: "ok", value: { mode } },
      ),
    ),
  };
  const click = createSelectionMenu({
    openPanel,
    session,
    logger,
    hasInPage,
    state: state as never,
  });
  const use = async (
    change?: Click,
    tab: Partial<chrome.tabs.Tab> | undefined = { id: TAB_ID },
  ) => {
    await click(recorded(change), tab as chrome.tabs.Tab);
    return session.readIncoming(TAB_ID);
  };
  return { calls, click, logger, onIncoming, openPanel, session, state, use };
}

describe("a selection on a public page", () => {
  it.each(["side-panel", "in-page"])("fills the tab's work in %s mode", async (mode) => {
    const { use, openPanel, onIncoming } = setUp({ mode });
    expect(await use()).toMatchObject({
      tab: "draft",
      source: {
        origin: "selection",
        text: "Remote work raises output.",
        target: null,
        comments: [],
        isShortened: false,
        hasMedia: false,
      },
    });
    expect(openPanel).toHaveBeenCalledExactlyOnceWith(TAB_ID);
    expect(onIncoming).toHaveBeenCalledOnce();
  });

  it("opens the panel before anything is waited for", () => {
    const { click, calls } = setUp();
    void click(recorded(), { id: TAB_ID } as chrome.tabs.Tab);
    expect(calls[0]).toBe("open");
  });

  it("is kept if the panel does not open: the user can open it from the toolbar", async () => {
    const { use, openPanel } = setUp();
    openPanel.mockRejectedValueOnce(new Error("no gesture"));
    expect((await use())?.source?.text).toBe("Remote work raises output.");
  });

  it("leaves the drafts that the tab already has", async () => {
    const { use, session } = setUp();
    const workspace: Workspace = {
      task: "comment",
      source: {
        origin: "pasted",
        text: "An earlier post",
        target: null,
        comments: [],
        isShortened: false,
        hasMedia: false,
      },
      draftSet: null,
      research: null,
    };
    await session.saveWorkspace(TAB_ID, workspace);
    await use();
    expect(await session.readWorkspace(TAB_ID)).toEqual({ status: "ok", value: workspace });
  });

  it.each([
    [30_000, 30_000],
    [PASTED_TEXT_MAX_CHARS, PASTED_TEXT_MAX_CHARS],
    [PASTED_TEXT_MAX_CHARS + 1, PASTED_TEXT_MAX_CHARS],
    [200_000, PASTED_TEXT_MAX_CHARS],
  ])("of %i characters is kept up to %i", async (length, kept) => {
    const { use } = setUp();
    expect((await use({ selectionText: "a".repeat(length) }))?.source?.text).toHaveLength(kept);
  });

  it("is cleaned before it is measured: hidden signs use up no room, and are no words (L2)", async () => {
    const hidden = "\u200B".repeat(PASTED_TEXT_MAX_CHARS);
    const { use } = setUp();
    expect(await use({ selectionText: hidden })).toBeNull();
    const selectionText = `${hidden}Remote\u180B\u180B work pays.`;
    expect((await use({ selectionText }))?.source?.text).toBe("Remote work pays.");
  });

  it("is never cut inside a visible sign", async () => {
    const { use } = setUp();
    const start = "a".repeat(PASTED_TEXT_MAX_CHARS - 1);
    expect((await use({ selectionText: `${start}👩‍💻 end` }))?.source?.text).toBe(start);
  });

  it.each([undefined, "", "  \n "])("without words (%j) changes nothing", async (selectionText) => {
    const { use } = setUp();
    expect(
      await use(selectionText === undefined ? { selectionText } : { selectionText }),
    ).toBeNull();
  });
});

describe("the address of the page", () => {
  it.each([
    ["/messaging/thread/1", "/messaging/thread/1"],
    ["/sales/inbox", "/sales/inbox"],
    ["/sales/chat/1", "/sales/chat/1"],
    ["/mynetwork/invitation-manager/", "/mynetwork/invitation-manager/"],
    ["/talent/inbox", "/talent/inbox"],
    ["an encoded path", "/%6Dessaging/"],
  ])("%s: the text is discarded, and the panel says so", async (_name, path) => {
    for (const mode of ["side-panel", "in-page"]) {
      const { use, onIncoming } = setUp({ mode });
      expect(await use({ pageUrl: `https://www.linkedin.com${path}` })).toMatchObject(OFF_NOTICE);
      expect(onIncoming).toHaveBeenCalledOnce();
    }
  });

  it("nothing of a discarded text is in the store", async () => {
    const { area } = createFakeSessionArea();
    const set = vi.spyOn(area, "set");
    const session = createSessionStore(area);
    const click = createSelectionMenu({
      openPanel: () => Promise.resolve(),
      session,
      logger: { log: () => Promise.resolve() },
      hasInPage: true,
      state: {
        consentStatus: () => Promise.resolve("given"),
        readSettings: () => Promise.resolve({ status: "ok", value: { mode: "side-panel" } }),
      } as never,
    });
    const secret = "a private message";
    await click(
      recorded({ pageUrl: "https://www.linkedin.com/messaging/", selectionText: secret }),
      { id: TAB_ID } as chrome.tabs.Tab,
    );
    expect(set).toHaveBeenCalled();
    expect(JSON.stringify(set.mock.calls)).not.toContain(secret);
  });

  it.each([
    ["the frame", { frameUrl: "https://www.linkedin.com/messaging/thread/1" }, {}],
    ["the tab, which has moved on", {}, { url: "https://www.linkedin.com/messaging/thread/1" }],
  ])("of %s counts too", async (_name, click, tab) => {
    const { use } = setUp();
    expect(await use(click, { id: TAB_ID, ...tab })).toMatchObject(OFF_NOTICE);
  });

  it.each(["/messaging-tips", "/in/inbox-hero", "/feed/?next=/messaging/"])(
    "%s only looks like a private one",
    async (path) => {
      const { use } = setUp();
      const found = await use({ pageUrl: `https://www.linkedin.com${path}` });
      expect(found?.source?.text).toBe("Remote work raises output.");
    },
  );

  it("is missing: the text is loaded, and the note beside it stays", async () => {
    const { use } = setUp();
    expect((await use({ pageUrl: undefined as never }))?.source?.origin).toBe("selection");
  });

  it.each(["https://example.com/", "https://www.linkedin.com.example.com/", "not an address"])(
    "%s is not LinkedIn, so nothing is stored",
    async (pageUrl) => {
      expect(await setUp().use({ pageUrl })).toBeNull();
    },
  );
});

describe("the text is not used", () => {
  it.each([
    ["without consent", { consent: "missing" }],
    ["after consent was withdrawn", { consent: "withdrawn" }],
    ["without a mode", { mode: null }],
    ["with settings that cannot be read", { mode: "broken" }],
    ["with a mode that this build does not have", { mode: "in-page", hasInPage: false }],
  ])("%s, but the panel opens and says what is missing", async (_name, options) => {
    const { use, openPanel } = setUp(options);
    expect(await use()).toBeNull();
    expect(openPanel).toHaveBeenCalledOnce();
  });

  it("by a click on another item, or without a tab", async () => {
    const { use, openPanel } = setUp();
    expect(await use({ menuItemId: "another" })).toBeNull();
    expect(await use({}, {})).toBeNull();
    expect(openPanel).not.toHaveBeenCalled();
  });

  it("if the consent cannot be read, and the reason is noted without text", async () => {
    const { use, state, logger } = setUp();
    state.consentStatus.mockRejectedValueOnce(new Error("Remote work raises output."));
    expect(await use()).toBeNull();
    expect(logger.log).toHaveBeenCalledExactlyOnceWith({ event: "message_failed", code: "E9" });
  });
});

describe("the menu item", () => {
  const create = vi.fn((_item: object, done: () => void) => done());
  const removeAll = vi.fn((done: () => void) => done());

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("chrome", { contextMenus: { create, removeAll }, runtime: {} });
  });

  it("exists for a selection on LinkedIn, and nowhere else", () => {
    registerSelectionMenu();
    expect(create).toHaveBeenCalledExactlyOnceWith(
      {
        id: SELECTION_MENU_ID,
        title: "Use selection in Luddy",
        contexts: ["selection"],
        documentUrlPatterns: ["https://www.linkedin.com/*"],
      },
      expect.any(Function),
    );
  });

  it("is made again after an update without a double", () => {
    registerSelectionMenu();
    expect(removeAll.mock.invocationCallOrder[0]).toBeLessThan(
      create.mock.invocationCallOrder[0] ?? 0,
    );
  });
});
