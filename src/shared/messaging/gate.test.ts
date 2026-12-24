import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { createLogger } from "@/shared/lib/logger";
import type { Settings } from "@/shared/storage/records";
import { StorageError } from "@/shared/storage/database";
import { MESSAGES, type MessageType, type PostContext, type Sender } from "./contracts";
import { type AppError, AppFailure } from "./errors";
import { TAB_MESSAGES_PER_MINUTE } from "./page-rate";
import { type AdmittedJob, createGate, type Handlers, joinHandlers } from "./gate";

const OWN_ID = "abcdefghijklmnopabcdefghijklmnop";
const OWN_ORIGIN = `chrome-extension://${OWN_ID}`;
const TAB = 7;
const LINKEDIN = "https://www.linkedin.com";
const FEED = `${LINKEDIN}/feed/`;
const OTHER_ORIGIN = "chrome-extension://ponmlkjihgfedcbaponmlkjihgfedcba";
const PRIVATE_TEXT = "made-up private text";

const source: PostContext = {
  origin: "page",
  text: PRIVATE_TEXT,
  target: null,
  comments: [],
  isShortened: false,
  hasMedia: false,
};
const voice = { tone: null, expertise: "", language: null, avoidPhrases: [], samples: [] };
const edit = { setId: "set-1", draftId: "draft-1", text: "Mine" };
const findings = { researchId: "research-1", claimIds: ["claim-1"], includeLinks: true };

/** One valid message for each type and sender that the contract lists. */
const VALID: Record<MessageType, Partial<Record<Sender, object>>> = {
  "state.get": { panel: { tabId: TAB }, app: {} },
  "worker.health": { panel: {}, app: {} },
  "page.view-state": { page: {} },
  "page.activate": { page: {} },
  "page.report": { page: { page: "unrecognised" } },
  "page.open-panel": { page: { tab: "research", source } },
  "page.open-setup": { page: { route: "consent" } },
  "panel.draft-from-findings": { panel: { tabId: TAB, ...findings } },
  "draft.used": {
    page: { setId: "set-1", how: "insert" },
    panel: { tabId: TAB, setId: "set-1", how: "copy" },
  },
  "workspace.get": { panel: { tabId: TAB } },
  "workspace.save-edit": { page: edit, panel: { tabId: TAB, ...edit } },
  "workspace.discard": { panel: { tabId: TAB } },
  "consent.agree": { app: { disclosureVersion: 1 } },
  "consent.withdraw": { app: {} },
  "mode.set": { app: { mode: "in-page" } },
  "settings.get": { app: {} },
  "settings.save-provider": {
    app: { provider: "openai", model: "made-up", baseUrl: "https://provider.invalid" },
  },
  "settings.list-models": { app: { baseUrl: "http://localhost:11434" } },
  "settings.use-provider": { app: { provider: "openai" } },
  "settings.remove-provider": { app: { provider: "openai" } },
  "settings.set-search-source": { app: { source: "none" } },
  "settings.accept-search-notice": { panel: { service: "tavily" } },
  "secret.set": { app: { id: "provider:openai", value: "made-up", keyMode: "stored" } },
  "secret.delete": { app: { id: "provider:openai" } },
  "voice.get": { app: {} },
  "voice.save": { app: { voice } },
  "voice.delete": { app: {} },
  "data.list": { app: {} },
  "data.delete": { app: { item: "usage" } },
  "data.delete-all": { app: {} },
};
/** Setting up, looking at what is stored and deleting it must work without consent. */
const WITHOUT_CONSENT: readonly MessageType[] = [
  "state.get",
  "worker.health",
  "page.open-setup",
  "consent.agree",
  "consent.withdraw",
  "data.list",
  "data.delete",
  "data.delete-all",
  "secret.delete",
  "voice.delete",
];
const TYPES = Object.keys(MESSAGES) as MessageType[];
const CASES = TYPES.flatMap((type) =>
  (["page", "panel", "app"] as const).map((from) => ({ type, from })),
);

/** The fields that Chrome 116 and 160 fill, seen in both. */
const fromPage = (url = FEED, change: object = {}): chrome.runtime.MessageSender => ({
  id: OWN_ID,
  frameId: 0,
  url,
  origin: new URL(url).origin,
  tab: { id: TAB, url } as chrome.tabs.Tab,
  ...change,
});
const fromExtension = (page: string, change: object = {}): chrome.runtime.MessageSender => ({
  id: OWN_ID,
  url: `${OWN_ORIGIN}/${page}`,
  origin: OWN_ORIGIN,
  ...change,
});
/** A page of Luddy in a tab. The side panel has neither a tab nor a frame. */
const inTab = (page: string, change: object = {}) =>
  fromExtension(page, {
    frameId: 0,
    tab: { id: TAB, url: `${OWN_ORIGIN}/${page}` } as chrome.tabs.Tab,
    ...change,
  });
const SENDERS = {
  page: fromPage(),
  panel: fromExtension("sidepanel.html"),
  app: inTab("app.html#/providers"),
};
const messageOf = (type: MessageType, from: Sender) => ({ v: 1, type, ...VALID[type][from] });
const refusal = (reason: string) => ({ v: 1, ok: false, error: { code: "policy", reason } });
const failure = (reason: string) => ({ v: 1, ok: false, error: { code: "E9", reason } });

const consentStatus = vi.fn<() => Promise<"given" | "missing" | "outdated">>();
const readSettings = vi.fn();
const takePageJobSlot = vi.fn<() => Promise<boolean>>();
const openPanel = vi.fn<(tabId: number) => Promise<void>>();
const log = vi.fn<(entry: object) => Promise<void>>();
/** Stands for every handler, and answers what the test wants. */
const handler = vi.fn<(call: object) => Promise<unknown>>();
const allHandlers = Object.fromEntries(TYPES.map((type) => [type, handler])) as Handlers;
const setMode = (mode: Settings["mode"]) =>
  readSettings.mockReset().mockResolvedValue({ status: "ok", value: { mode } });

/** Whether Chrome still gives Luddy access to LinkedIn. */
const hasAccess = vi.fn<() => Promise<boolean>>();
const gateWith = (change: object = {}) =>
  createGate({
    extensionId: OWN_ID,
    hasInPage: true,
    state: { consentStatus, readSettings },
    session: { takePageJobSlot },
    openPanel,
    hasAccess,
    logger: createLogger({ state: { consentStatus }, session: { addDiagnostic: log } }),
    handlers: allHandlers,
    ...change,
  });
let gate = gateWith();

beforeEach(() => {
  consentStatus.mockReset().mockResolvedValue("given");
  hasAccess.mockReset().mockResolvedValue(true);
  setMode("in-page");
  takePageJobSlot.mockReset().mockResolvedValue(true);
  openPanel.mockReset().mockResolvedValue();
  log.mockReset().mockResolvedValue();
  handler.mockReset().mockResolvedValue({});
  gate = gateWith();
});

describe("after the user has taken the access to LinkedIn away in Chrome (M3 of the review)", () => {
  it.each([
    ["no access", () => Promise.resolve(false)],
    ["no answer", () => Promise.reject(new Error("made up"))],
  ])("%s: an open page can do nothing more", async (_name, answer) => {
    hasAccess.mockImplementation(answer);
    expect(await gate.answer(messageOf("page.view-state", "page"), SENDERS.page)).toEqual(
      refusal("mode_off"),
    );
    expect(handler).not.toHaveBeenCalled();
    const job = { ...SENDERS.page, from: "page", tabId: TAB } as unknown as AdmittedJob;
    expect(await gate.recheckJob(job)).toBe("mode_off");
    await gate.answer(messageOf("state.get", "panel"), SENDERS.panel);
    expect(handler).toHaveBeenCalledOnce();
  });
});

describe("who may send what", () => {
  it.each(CASES)("$type from the $from", async ({ type, from }) => {
    const [message] = Object.values(VALID[type]);
    const isAllowed = VALID[type][from] !== undefined;
    const sent = isAllowed ? messageOf(type, from) : { v: 1, type, ...message };

    const answer = await gate.answer(sent, SENDERS[from]);

    expect(handler).toHaveBeenCalledTimes(isAllowed ? 1 : 0);
    if (!isAllowed) expect(answer).toEqual(refusal("invalid_request"));
  });

  it("the table holds every type of the contract with its senders", () => {
    const senders = (one: object) => Object.keys(one).toSorted();

    expect(Object.keys(VALID).toSorted()).toEqual(TYPES.toSorted());
    for (const type of TYPES) {
      expect(senders(VALID[type])).toEqual(senders(MESSAGES[type].requests));
    }
  });

  const strangers: Record<string, chrome.runtime.MessageSender> = {
    "another extension": { ...fromExtension("app.html"), id: "ponmlkjihgfedcbaponmlkjihgfedcba" },
    "another extension's page": {
      id: OWN_ID,
      url: `${OTHER_ORIGIN}/app.html`,
      origin: OTHER_ORIGIN,
    },
    "Luddy's address with the origin of LinkedIn": inTab("app.html", { origin: LINKEDIN }),
    "the panel's address with the origin of LinkedIn": fromExtension("sidepanel.html", {
      origin: LINKEDIN,
    }),
    "Luddy's address with the origin of another extension": inTab("app.html", {
      origin: OTHER_ORIGIN,
    }),
    "Luddy's address with an origin that only begins alike": inTab("app.html", {
      origin: `${OWN_ORIGIN}.elsewhere.invalid`,
    }),
    "Luddy's address with an origin that is hidden": inTab("app.html", { origin: "null" }),
    "Luddy's address without an origin": inTab("app.html", { origin: undefined }),
    "the panel's address without an origin": fromExtension("sidepanel.html", {
      origin: undefined,
    }),
    "Luddy's address in a tab of LinkedIn": inTab("app.html", { tab: { id: TAB, url: FEED } }),
    "the panel's address in a tab of LinkedIn": fromExtension("sidepanel.html", {
      tab: { id: TAB, url: FEED },
    }),
    "Luddy's address in a tab of another extension": inTab("app.html", {
      tab: { id: TAB, url: `${OTHER_ORIGIN}/app.html` },
    }),
    "Luddy's address in a tab without an address": inTab("app.html", { tab: { id: TAB } }),
    "LinkedIn's address with another origin": fromPage(FEED, {
      origin: "https://elsewhere.invalid",
    }),
    "LinkedIn's address with the origin of Luddy": fromPage(FEED, { origin: OWN_ORIGIN }),
    "LinkedIn's address with an origin that is hidden": fromPage(FEED, { origin: "null" }),
    "LinkedIn's address without an origin": fromPage(FEED, { origin: undefined }),
    "nobody that is known": {},
    "a sender without an address": { id: OWN_ID },
    "an address that is none": { id: OWN_ID, url: "not an address" },
    "another page of Luddy": fromExtension("other.html"),
    "a frame inside a page of Luddy": fromExtension("app.html", { frameId: 3 }),
    "a sub-frame of LinkedIn": fromPage(FEED, { frameId: 4 }),
    "a LinkedIn sender without a frame": fromPage(FEED, { frameId: undefined }),
    "a LinkedIn sender without a tab": fromPage(FEED, { tab: undefined }),
    "a tab without an ID": fromPage(FEED, { tab: { url: FEED } }),
    "another site": fromPage("https://elsewhere.invalid/feed/"),
    "LinkedIn without HTTPS": fromPage("http://www.linkedin.com/feed/"),
    "another host of LinkedIn": fromPage("https://linkedin.com/feed/"),
    "another port": fromPage("https://www.linkedin.com:8443/feed/"),
    "a host that only looks alike": fromPage("https://www.linkedin.com.elsewhere.invalid/"),
    "a tab that shows another site by now": fromPage(FEED, {
      tab: { id: TAB, url: "https://elsewhere.invalid/" },
    }),
  };

  it.each(Object.entries(strangers))("refuses %s", async (_name, sender) => {
    for (const { type, from } of CASES) {
      expect(await gate.answer(messageOf(type, from), sender)).toEqual(refusal("invalid_request"));
    }
    expect(handler).not.toHaveBeenCalled();
    expect(openPanel).not.toHaveBeenCalled();
  });

  it.each(["/messaging/thread/1/", "/sales/inbox", "/talent/inbox/1", "/%6Dessaging"])(
    "refuses everything from the private page %s",
    async (path) => {
      const url = `https://www.linkedin.com${path}`;
      // Chrome may still give the address from which the page's script was started.
      const senders = [fromPage(url), fromPage(FEED, { tab: { id: TAB, url } })];
      for (const sender of senders) {
        for (const { type } of CASES.filter(
          (one) => VALID[one.type][one.from] && one.from === "page",
        )) {
          expect(await gate.answer(messageOf(type, "page"), sender)).toEqual(
            refusal("messaging_page"),
          );
        }
      }
      expect(handler).not.toHaveBeenCalled();
      expect(openPanel).not.toHaveBeenCalled();
    },
  );

  it("accepts a page of Luddy in a tab as well as the panel, which has no tab", async () => {
    const health = { v: 1, type: "worker.health" };
    await gate.answer(health, inTab("app.html"));
    await gate.answer(health, fromExtension("sidepanel.html"));

    expect(handler.mock.calls).toEqual([
      [{ from: "app", message: health }],
      [{ from: "panel", message: health }],
    ]);
  });

  it("accepts a page whose tab address Chrome does not tell", async () => {
    await gate.answer(messageOf("page.activate", "page"), fromPage(FEED, { tab: { id: TAB } }));

    expect(handler).toHaveBeenCalledOnce();
  });
});

describe("what a message may hold", () => {
  it.each([
    ["an unknown field", { v: 1, type: "page.activate", url: "https://elsewhere.invalid" }],
    ["an unknown type", { v: 1, type: "page.fetch" }],
    ["a type from the object's prototype", { v: 1, type: "constructor" }],
    ["another version", { v: 2, type: "page.activate" }],
    ["no version", { type: "page.activate" }],
    ["a value of the wrong type", { v: 1, type: "page.open-setup", route: 1 }],
    ["an address as a route", { v: 1, type: "page.open-setup", route: "//elsewhere.invalid" }],
    ["text", "page.activate"],
    ["null", null],
    ["nothing", undefined],
    ["the change signal", { v: 1, type: "state.changed" }],
  ])("refuses %s", async (_name, message) => {
    expect(await gate.answer(message, SENDERS.page)).toEqual(refusal("invalid_request"));
    expect(handler).not.toHaveBeenCalled();
  });

  it("gives the handler the checked message and who sent it", async () => {
    await gate.answer(messageOf("page.activate", "page"), SENDERS.page);
    await gate.answer(messageOf("workspace.get", "panel"), SENDERS.panel);

    expect(handler.mock.calls).toEqual([
      [{ from: "page", tabId: TAB, message: { v: 1, type: "page.activate" } }],
      [{ from: "panel", message: { v: 1, type: "workspace.get", tabId: TAB } }],
    ]);
  });

  it("a handler knows the fields of its message: type", () => {
    type CallOf<Type extends MessageType> = Parameters<NonNullable<Handlers[Type]>>[0];

    expectTypeOf<CallOf<"mode.set">["from"]>().toEqualTypeOf<"app">();
    expectTypeOf<CallOf<"mode.set">["message"]["mode"]>().toEqualTypeOf<"in-page" | "side-panel">();
    expectTypeOf<CallOf<"draft.used">["from"]>().toEqualTypeOf<"page" | "panel">();
    expectTypeOf<CallOf<"page.activate">["tabId"]>().toEqualTypeOf<number>();
  });
});

describe("consent", () => {
  const cases = CASES.filter(({ type, from }) => VALID[type][from] !== undefined);

  describe.each(["missing", "outdated"] as const)("%s", (status) => {
    it.each(cases)("$type from the $from", async ({ type, from }) => {
      consentStatus.mockResolvedValue(status);
      const isAllowed = WITHOUT_CONSENT.includes(type);

      const answer = await gate.answer(messageOf(type, from), SENDERS[from]);

      expect(handler).toHaveBeenCalledTimes(isAllowed ? 1 : 0);
      if (!isAllowed) expect(answer).toEqual(refusal("consent_missing"));
      expect(log).not.toHaveBeenCalled();
    });
  });

  it("is asked for again with every message", async () => {
    await gate.answer(messageOf("page.activate", "page"), SENDERS.page);
    consentStatus.mockResolvedValue("missing");

    expect(await gate.answer(messageOf("page.activate", "page"), SENDERS.page)).toEqual(
      refusal("consent_missing"),
    );
    expect(handler).toHaveBeenCalledOnce();
  });

  it("that cannot be read means no", async () => {
    consentStatus.mockRejectedValue(new StorageError("UnknownError"));

    expect(await gate.answer(messageOf("settings.get", "app"), SENDERS.app)).toEqual(
      refusal("consent_missing"),
    );
  });
});

describe("mode", () => {
  const settings = {
    "side panel only": { status: "ok", value: { mode: "side-panel" } },
    "not chosen": { status: "ok", value: { mode: null } },
    "no settings": { status: "missing" },
    "damaged settings": { status: "unreadable" },
  };

  it.each(Object.entries(settings))("%s: the page may only open setup", async (_name, stored) => {
    readSettings.mockResolvedValue(stored);

    for (const type of TYPES.filter((one) => VALID[one].page)) {
      const answer = await gate.answer(messageOf(type, "page"), SENDERS.page);
      if (type === "page.open-setup") expect(answer).toMatchObject({ ok: true });
      else expect(answer).toEqual(refusal("mode_off"));
    }
    expect(handler).toHaveBeenCalledOnce();
  });

  it("does not matter for the panel and the app page", async () => {
    setMode(null);

    await gate.answer(messageOf("workspace.discard", "panel"), SENDERS.panel);
    await gate.answer(messageOf("mode.set", "app"), SENDERS.app);

    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("a build without the in-page part refuses pages in any mode", async () => {
    gate = gateWith({ hasInPage: false });

    for (const type of TYPES.filter((one) => VALID[one].page)) {
      expect(await gate.answer(messageOf(type, "page"), SENDERS.page)).toEqual(refusal("mode_off"));
    }
    expect(openPanel).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("opening the panel before consent is known", () => {
  const openIt = messageOf("page.open-panel", "page");

  it("happens in the same call, before anything is waited for", async () => {
    const answer = gate.answer(openIt, SENDERS.page);

    expect(openPanel).toHaveBeenCalledExactlyOnceWith(TAB);
    expect(handler).not.toHaveBeenCalled();
    expect(await answer).toMatchObject({ ok: true });
    expect(handler).toHaveBeenCalledOnce();
    const order = [openPanel, consentStatus, readSettings, handler].map(
      ({ mock }) => mock.invocationCallOrder[0],
    );
    expect(order).toEqual(order.toSorted((a = 0, b = 0) => a - b));
  });

  it.each(["missing", "outdated"] as const)(
    "with consent %s the panel opens, and the text goes nowhere",
    async (status) => {
      consentStatus.mockResolvedValue(status);

      const answer = await gate.answer(openIt, SENDERS.page);

      expect(answer).toEqual(refusal("consent_missing"));
      expect(openPanel).toHaveBeenCalledExactlyOnceWith(TAB);
      expect(handler).not.toHaveBeenCalled();
      expect(log).not.toHaveBeenCalled();
    },
  );

  it("with the page switched off the text goes nowhere either", async () => {
    setMode("side-panel");

    expect(await gate.answer(openIt, SENDERS.page)).toEqual(refusal("mode_off"));
    expect(handler).not.toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain(PRIVATE_TEXT);
  });

  it("no other message opens it", async () => {
    for (const { type, from } of CASES.filter((one) => one.type !== "page.open-panel")) {
      await gate.answer(messageOf(type, from), SENDERS[from]);
    }

    expect(openPanel).not.toHaveBeenCalled();
  });

  it("a malformed one does not open it", async () => {
    await gate.answer({ ...openIt, url: "https://elsewhere.invalid" }, SENDERS.page);

    expect(openPanel).not.toHaveBeenCalled();
  });

  it.each([
    ["later", () => Promise.reject(new Error(PRIVATE_TEXT))],
    [
      "at once",
      () => {
        throw new Error(PRIVATE_TEXT);
      },
    ],
  ])("if Chrome refuses %s, nothing is stored and the page is told", async (_name, refuse) => {
    openPanel.mockImplementation(refuse);

    expect(await gate.answer(openIt, SENDERS.page)).toEqual(failure("panel_not_opened"));
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("answers", () => {
  const ask = () => gate.answer(messageOf("secret.set", "app"), SENDERS.app);

  it("hold the data of the handler", async () => {
    handler.mockResolvedValue({ last4: "wxyz" });

    expect(await ask()).toEqual({ v: 1, ok: true, data: { last4: "wxyz" } });
    expect(log).not.toHaveBeenCalled();
  });

  it("never hold more than the contract allows, for example a whole key", async () => {
    for (const data of [{ last4: "made-up-key" }, { last4: "wxyz", value: "made-up-key" }, null]) {
      handler.mockResolvedValue(data);
      expect(await ask()).toEqual(failure("invalid_answer"));
    }
  });

  it("hold the error that a handler reports", async () => {
    const error = { code: "policy", reason: "notice_needed" } as const;
    handler.mockRejectedValue(new AppFailure(error));

    expect(await ask()).toEqual({ v: 1, ok: false, error });
    expect(log).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: "message_failed", code: "notice_needed" }),
    );
  });

  it("say nothing about an unexpected error", async () => {
    handler.mockRejectedValue(new Error(PRIVATE_TEXT));

    expect(await ask()).toEqual(failure("internal_error"));
    expect(log).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: "message_failed", code: "E9" }),
    );
  });

  it.each([
    ["a sentence as the reason", { code: "E9", reason: `${PRIVATE_TEXT} was refused` }],
    ["an unknown code", { code: "E99", reason: "made_up" }],
    ["an unknown reason of a refusal", { code: "policy", reason: "made_up" }],
    ["an extra field", { code: "E1", reason: "made_up", detail: PRIVATE_TEXT }],
    ["nothing", undefined],
  ])("never hold an error outside the contract: %s", async (_name, error) => {
    const thrown = new AppFailure({ code: "E9", reason: "made_up" });
    handler.mockRejectedValue(Object.assign(thrown, { error: error as AppError }));

    expect(await ask()).toEqual(failure("internal_error"));
    expect(JSON.stringify(log.mock.calls)).not.toContain(PRIVATE_TEXT);
  });

  it("say so if this version has no handler", async () => {
    gate = gateWith({ handlers: {} });

    expect(await ask()).toEqual(failure("not_available"));
  });

  it("arrive even if the log fails", async () => {
    log.mockRejectedValue(new StorageError("SessionStorage"));
    handler.mockRejectedValue(new Error("made up"));

    expect(await ask()).toEqual(failure("internal_error"));
  });

  it("a refusal is logged by its reason only", async () => {
    await gate.answer({ v: 1, type: PRIVATE_TEXT }, SENDERS.page);

    expect(log).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        event: "message_refused",
        code: "invalid_request",
      }),
    );
  });

  it("nothing is logged after everything was deleted, even if that ended in an error", async () => {
    handler.mockImplementation(() => {
      consentStatus.mockResolvedValue("missing");
      return Promise.reject(new StorageError("made up"));
    });

    await gate.answer(messageOf("data.delete-all", "app"), SENDERS.app);

    expect(log).not.toHaveBeenCalled();
  });
});

describe("jobs", () => {
  const base = { v: 1, requestId: "request-1", destinationId: "destination-1" };
  const draft = { ...base, kind: "draft", task: "comment", source };
  const research = { ...base, tabId: TAB, kind: "research", mode: "search", source };
  const test = { ...base, kind: "test", target: "openai" };
  const refused = (reason: string) => ({ ok: false, error: { code: "policy", reason } });

  it("accepts each kind from its own sender", async () => {
    expect(await gate.admitJob(draft, SENDERS.page)).toEqual({
      ok: true,
      job: { from: "page", tabId: TAB, request: draft },
    });
    expect(await gate.admitJob(research, SENDERS.panel)).toEqual({
      ok: true,
      job: { from: "panel", request: research },
    });
    expect(await gate.admitJob(test, SENDERS.app)).toEqual({
      ok: true,
      job: { from: "app", request: test },
    });
  });

  it.each([
    ["research from the page", research, SENDERS.page],
    ["a page that names a tab", { ...draft, tabId: 8 }, SENDERS.page],
    ["a test from the panel", test, SENDERS.panel],
    ["a draft from the app page", draft, SENDERS.app],
    ["an unknown field", { ...draft, prompt: "made up" }, SENDERS.page],
    ["no known sender", draft, undefined],
  ])("refuses %s", async (_name, request, sender) => {
    expect(await gate.admitJob(request, sender)).toEqual(refused("invalid_request"));
    expect(takePageJobSlot).not.toHaveBeenCalled();
  });

  it("refuses a private page", async () => {
    const sender = fromPage("https://www.linkedin.com/messaging/thread/1/");

    expect(await gate.admitJob(draft, sender)).toEqual(refused("messaging_page"));
  });

  it("refuses all of them without consent", async () => {
    consentStatus.mockResolvedValue("missing");

    expect(await gate.admitJob(draft, SENDERS.page)).toEqual(refused("consent_missing"));
    expect(await gate.admitJob(research, SENDERS.panel)).toEqual(refused("consent_missing"));
    expect(await gate.admitJob(test, SENDERS.app)).toEqual(refused("consent_missing"));
    expect(takePageJobSlot).not.toHaveBeenCalled();
  });

  it("refuses the page, and only the page, when the mode is off", async () => {
    setMode("side-panel");

    expect(await gate.admitJob(draft, SENDERS.page)).toEqual(refused("mode_off"));
    expect(await gate.admitJob(research, SENDERS.panel)).toMatchObject({ ok: true });
  });

  it("refuses the page after 10 jobs in a minute, and never counts the panel", async () => {
    takePageJobSlot.mockResolvedValue(false);

    expect(await gate.admitJob(draft, SENDERS.page)).toEqual(refused("rate_limited"));
    expect(await gate.admitJob(research, SENDERS.panel)).toMatchObject({ ok: true });
    expect(takePageJobSlot).toHaveBeenCalledOnce();
  });

  it("refuses the page if the count cannot be read", async () => {
    takePageJobSlot.mockRejectedValue(new StorageError("SessionStorage"));

    expect(await gate.admitJob(draft, SENDERS.page)).toEqual(refused("rate_limited"));
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ event: "message_refused", code: "rate_limited" }),
    );
  });

  it("checks consent and mode of a running job again, and does not count it twice", async () => {
    const page = { from: "page", tabId: TAB, request: draft } as AdmittedJob;
    const panel = { from: "panel", request: research } as AdmittedJob;
    expect(await gate.recheckJob(page)).toBeNull();

    setMode("side-panel");
    expect(await gate.recheckJob(page)).toBe("mode_off");
    expect(await gate.recheckJob(panel)).toBeNull();

    consentStatus.mockRejectedValue(new StorageError("made up"));
    expect(await gate.recheckJob(panel)).toBe("consent_missing");
    expect(takePageJobSlot).not.toHaveBeenCalled();
  });
});

describe("joinHandlers", () => {
  it("joins the maps of all features", () => {
    const one = { "voice.delete": vi.fn() };
    const two = { "consent.withdraw": vi.fn() };

    expect(joinHandlers([one, {}, two])).toEqual({ ...one, ...two });
  });

  it("refuses two handlers for one message", () => {
    const one = { "voice.delete": vi.fn() };

    expect(() => joinHandlers([one, { ...one }])).toThrow("voice.delete");
  });
});

describe("the limit for a page's messages", () => {
  it("refuses a flood, opens no panel and writes nothing", async () => {
    const page = gateWith();
    const opening = messageOf("page.open-panel", "page");
    for (let count = 0; count < TAB_MESSAGES_PER_MINUTE; count += 1) {
      await page.answer(messageOf("page.view-state", "page"), SENDERS.page);
    }
    openPanel.mockClear();
    log.mockClear();
    expect(await page.answer(opening, SENDERS.page)).toEqual(refusal("rate_limited"));
    expect(openPanel).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it("does not touch Luddy's own pages", async () => {
    const own = gateWith();
    for (let count = 0; count <= TAB_MESSAGES_PER_MINUTE; count += 1) {
      await own.answer(messageOf("state.get", "app"), SENDERS.app);
    }
    expect(handler).toHaveBeenCalledTimes(TAB_MESSAGES_PER_MINUTE + 1);
  });
});
