/** Whether Chrome starts the trigger script, against a made-up `chrome.scripting` that keeps a list. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { syncTriggerScript, watchAccess } from "./trigger-registration";

type Script = chrome.scripting.RegisteredContentScript;
type State = Parameters<typeof syncTriggerScript>[0];
type Settings = Awaited<ReturnType<State["readSettings"]>>;

let registered: readonly Script[] = [];
let hasAccess = true;
let consent: Awaited<ReturnType<State["consentStatus"]>> = "given";
let mode: "in-page" | "side-panel" | null = "in-page";
const register = vi.fn((scripts: Script[]) => {
  if (scripts.some(({ id }) => registered.some((one) => one.id === id))) {
    return Promise.reject(new Error("Duplicate script ID"));
  }
  registered = [...registered, ...scripts];
  return Promise.resolve();
});
const unregister = vi.fn(({ ids = [] }: { ids?: string[] }) => {
  registered = registered.filter(({ id }) => !ids.includes(id));
  return Promise.resolve();
});
const listeners = {
  added: vi.fn<(run: () => void) => void>(),
  removed: vi.fn<(run: () => void) => void>(),
};

const state: State = {
  consentStatus: () => Promise.resolve(consent),
  readSettings: () =>
    Promise.resolve({
      status: "ok",
      value: { mode, activeProvider: null, searchSource: "none", searchNoticeAcceptedFor: null },
    } as Settings),
};

beforeEach(() => {
  registered = [];
  hasAccess = true;
  consent = "given";
  mode = "in-page";
  vi.clearAllMocks();
  vi.stubGlobal("chrome", {
    permissions: {
      contains: () => Promise.resolve(hasAccess),
      onAdded: { addListener: listeners.added },
      onRemoved: { addListener: listeners.removed },
    },
    scripting: {
      getRegisteredContentScripts: ({ ids = [] }: { ids?: string[] }) =>
        Promise.resolve(registered.filter(({ id }) => ids.includes(id))),
      registerContentScripts: register,
      unregisterContentScripts: unregister,
    },
  });
});

describe("the trigger script (AC-017c)", () => {
  it("is registered for LinkedIn, and for the top frame only", async () => {
    await syncTriggerScript(state);

    expect(registered).toEqual([
      {
        id: "luddy-trigger",
        js: ["trigger.js"],
        matches: ["https://www.linkedin.com/*"],
        allFrames: false,
        runAt: "document_idle",
      },
    ]);
  });

  it("stays registered once when the worker starts again", async () => {
    await syncTriggerScript(state);
    await syncTriggerScript(state);

    expect(register).toHaveBeenCalledOnce();
    expect(unregister).not.toHaveBeenCalled();
  });

  it("comes back if Chrome has forgotten it, as after an update", async () => {
    await syncTriggerScript(state);
    registered = [];
    await syncTriggerScript(state);

    expect(registered).toHaveLength(1);
  });

  it("is registered once when two changes come at the same time", async () => {
    await Promise.all([syncTriggerScript(state), syncTriggerScript(state)]);

    expect(registered).toHaveLength(1);
    expect(register).toHaveBeenCalledOnce();
  });

  it.each([
    ["side panel only is chosen", () => (mode = "side-panel")],
    ["no mode is chosen", () => (mode = null)],
    ["consent is withdrawn", () => (consent = "missing")],
    ["the disclosure has changed", () => (consent = "outdated")],
    ["Chrome gives no access", () => (hasAccess = false)],
  ])("goes when %s", async (_name, change) => {
    await syncTriggerScript(state);
    change();
    await syncTriggerScript(state);

    expect(registered).toEqual([]);
  });

  it("goes when the settings cannot be read", async () => {
    await syncTriggerScript(state);
    await syncTriggerScript({
      ...state,
      readSettings: () => Promise.resolve({ status: "unreadable" }),
    });

    expect(registered).toEqual([]);
  });

  it("a failure is reported, and does not stop the next try", async () => {
    register.mockRejectedValueOnce(new Error("made up"));

    await expect(syncTriggerScript(state)).rejects.toThrow("made up");
    await syncTriggerScript(state);

    expect(registered).toHaveLength(1);
  });
});

it("a change of access in Chrome is noticed, whether it is given or taken", () => {
  const onChange = vi.fn(() => Promise.resolve());
  watchAccess(onChange);

  listeners.removed.mock.lastCall?.[0]();
  listeners.added.mock.lastCall?.[0]();

  expect(onChange).toHaveBeenCalledTimes(2);
});
