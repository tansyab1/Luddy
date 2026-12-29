import { beforeEach, describe, expect, it, vi } from "vitest";
import { MESSAGES } from "@/shared/messaging/contracts";
import { createSessionStore, SETUP_OPENINGS_PER_MINUTE } from "@/shared/storage/session-store";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import { openSetup } from "./open-setup";

const APP = "chrome-extension://luddy/app.html";
const getContexts = vi.fn<(filter: object) => Promise<object[]>>();
const create = vi.fn(() => Promise.resolve({}));
const update = vi.fn(() => Promise.resolve({}));
const focus = vi.fn(() => Promise.resolve({}));

const opener = () => openSetup(createSessionStore(createFakeSessionArea().area));

beforeEach(() => {
  vi.clearAllMocks();
  getContexts.mockResolvedValue([]);
  vi.stubGlobal("chrome", {
    runtime: { getContexts, getURL: (path: string) => `chrome-extension://luddy${path}` },
    tabs: { create, update },
    windows: { update: focus },
  });
});

describe("the setup, opened by a page", () => {
  it.each(["consent", "mode", "connect", "providers", "providers/ollama"] as const)(
    "%s opens in a new tab",
    async (route) => {
      await opener()(route);
      expect(create).toHaveBeenCalledExactlyOnceWith({ url: `${APP}#/${route}` });
    },
  );

  it("uses the tab that is open already", async () => {
    getContexts.mockResolvedValue([
      { documentUrl: `${APP}#/data`, tabId: 9, windowId: 2 },
      { documentUrl: `${APP}#/voice`, tabId: 10, windowId: 3 },
    ]);
    await opener()("providers/openai");
    expect(getContexts).toHaveBeenCalledWith({ contextTypes: ["TAB"] });
    expect(create).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledExactlyOnceWith(9, {
      active: true,
      url: `${APP}#/providers/openai`,
    });
    expect(focus).toHaveBeenCalledExactlyOnceWith(2, { focused: true });
  });

  it("does not load a page again that is already right, so typed text stays", async () => {
    getContexts.mockResolvedValue([{ documentUrl: `${APP}#/connect`, tabId: 9, windowId: 2 }]);
    await opener()("connect");
    expect(update).toHaveBeenCalledExactlyOnceWith(9, { active: true });
  });

  it("does not take a tab with another page of Luddy, for example the side panel", async () => {
    getContexts.mockResolvedValue([
      { documentUrl: "chrome-extension://luddy/sidepanel.html", tabId: 9, windowId: 2 },
      { tabId: 10, windowId: 2 },
    ]);
    await opener()("mode");
    expect(create).toHaveBeenCalledOnce();
  });

  it("opens a new tab if the old one closes at that moment", async () => {
    getContexts.mockResolvedValue([{ documentUrl: `${APP}#/data`, tabId: 9, windowId: 2 }]);
    update.mockRejectedValueOnce(new Error("No tab with id: 9."));
    await opener()("mode");
    expect(create).toHaveBeenCalledOnce();
  });

  it("happens only a few times a minute, with a new and with an old tab", async () => {
    const open = opener();
    for (let turn = 0; turn < SETUP_OPENINGS_PER_MINUTE; turn += 1) await open("mode");
    await expect(open("mode")).rejects.toMatchObject({
      error: { code: "policy", reason: "rate_limited" },
    });
    getContexts.mockResolvedValue([{ documentUrl: `${APP}#/data`, tabId: 9, windowId: 2 }]);
    await expect(open("mode")).rejects.toThrow();
    expect(create).toHaveBeenCalledTimes(SETUP_OPENINGS_PER_MINUTE);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("what a page may ask for", () => {
  const { page } = MESSAGES["page.open-setup"].requests;
  it.each([
    "https://example.com",
    "chrome-extension://other/app.html",
    "//example.com",
    "providers/unknown",
    "providers/openai/more",
    "data",
    "",
  ])("not %j", (route) => {
    expect(page.safeParse({ v: 1, type: "page.open-setup", route }).success).toBe(false);
  });
});
