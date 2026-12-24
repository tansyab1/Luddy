/**
 * Withdrawing and deleting everything through all that `background.ts` wires, while a request runs
 * (AC-016d, AC-025b). In both builds, because the first release has no in-page part.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import background from "@/entrypoints/background";
import { storedDestination } from "@/features/providers/application/stored-destination";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import type { JobEvent } from "@/shared/messaging/contracts";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { createFakePort } from "../setup/fake-port";
import { rawRecords, useEmptyDatabase } from "../setup/indexed-db";
import { createFakeSessionArea } from "../setup/session-area";

const parts = vi.hoisted(() => ({ HAS_IN_PAGE: true }));
vi.mock("@/shared/config/build-parts", async (original) => {
  const actual = await original<Record<string, unknown>>();
  return Object.defineProperty({ ...actual }, "HAS_IN_PAGE", {
    enumerable: true,
    get: () => parts.HAS_IN_PAGE,
  });
});

const ORIGIN = "https://api.openai.com";
const TAB = 7;
const LINKEDIN = "https://www.linkedin.com/*";
const url = (page: string) => `chrome-extension://luddy/${page}.html`;
const from = (page: string) =>
  ({
    id: "luddy",
    origin: "chrome-extension://luddy",
    url: url(page),
  }) as chrome.runtime.MessageSender;

type Answer = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  answer: (response: unknown) => void,
) => boolean;
const connect = vi.fn<(listener: (port: chrome.runtime.Port) => void) => void>();
const message = vi.fn<(listener: Answer) => void>();
const network = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const pageSignal = vi.fn(() => Promise.resolve());
let area = createFakeSessionArea();
let access: string[] = [];
let scripts: object[] = [];

const ask = (fields: object, sender = from("app")) =>
  new Promise((resolve) => message.mock.lastCall?.[0]({ v: 1, ...fields }, sender, resolve));

/** A request that the provider never answers. It ends only if Luddy stops it. */
async function startDraft() {
  const state = createStateRepository({ onWrite: () => Promise.resolve() });
  const readModelFact = () => Promise.resolve("unknown" as const);
  const line = await storedDestination({ state, readModelFact });
  const { worker, screen } = createFakePort(from("sidepanel"));
  const events: JobEvent[] = [];
  screen.onMessage.addListener((event: JobEvent) => void events.push(event));
  connect.mock.lastCall?.[0](worker);
  screen.postMessage({
    ...{ v: 1, requestId: crypto.randomUUID(), tabId: TAB, kind: "draft", task: "comment" },
    destinationId: line.isReady ? line.destinationId : "none",
    source: {
      ...{ origin: "pasted", text: "Marker post.", target: null, comments: [] },
      ...{ isShortened: false, hasMedia: false },
    },
  });
  await vi.waitFor(() => expect(network).toHaveBeenCalledOnce(), { timeout: 4_000 });
  return events;
}

async function setUp() {
  const onWrite = () => Promise.resolve();
  const state = createStateRepository({ onWrite });
  const config = { type: "openai", model: "model-a", baseUrl: ORIGIN, jsonMode: "schema" } as const;
  await state.saveProvider({ ...config, lastTestedAt: null });
  await state.updateSettings({
    activeProvider: "openai",
    mode: parts.HAS_IN_PAGE ? "in-page" : "side-panel",
  });
  await createVault({ session: area.area, onWrite }).putSecret("provider:openai", {
    ...{ value: "made-up-words-for-a-test-wxyz", origin: ORIGIN, keyMode: "stored" },
  });
  await state.saveConsent({ version: DISCLOSURE_VERSION, agreedAt: "2026-12-24T10:00:00.000Z" });
}

const event = { addListener: vi.fn() };
beforeEach(() => {
  useEmptyDatabase();
  area = createFakeSessionArea();
  access = [LINKEDIN, `${ORIGIN}/*`];
  scripts = [];
  pageSignal.mockClear();
  network.mockReset().mockImplementation(
    (_url, { signal }) =>
      new Promise((_, reject) => {
        signal?.addEventListener("abort", () => reject(new DOMException("made up", "AbortError")));
      }),
  );
  vi.stubGlobal("fetch", network);
  vi.stubGlobal("chrome", {
    runtime: {
      id: "luddy",
      sendMessage: () => Promise.resolve(),
      getManifest: () => ({}),
      onConnect: { addListener: connect },
      onMessage: { addListener: message },
      onInstalled: event,
    },
    permissions: {
      contains: ({ origins }: { origins: string[] }) =>
        Promise.resolve(origins.every((origin) => access.includes(origin))),
      getAll: () => Promise.resolve({ origins: access }),
      remove: ({ origins }: { origins: string[] }) => {
        access = access.filter((origin) => !origins.includes(origin));
        return Promise.resolve(true);
      },
      ...{ onAdded: event, onRemoved: event },
    },
    scripting: {
      getRegisteredContentScripts: () => Promise.resolve(scripts),
      registerContentScripts: (more: object[]) => Promise.resolve(void (scripts = more)),
      unregisterContentScripts: () => Promise.resolve(void (scripts = [])),
    },
    storage: { session: area.area },
    tabs: { query: () => Promise.resolve([{ id: TAB }]), sendMessage: pageSignal },
    contextMenus: { onClicked: event },
    sidePanel: { open: vi.fn(), setPanelBehavior: () => Promise.resolve() },
  });
});

const STOPPED = { type: "error", error: { code: "policy", reason: "consent_missing" } };

describe.each([
  ["with the in-page part", true],
  ["without it, as in the first release", false],
])("%s", (_name, hasInPage) => {
  beforeEach(async () => {
    parts.HAS_IN_PAGE = hasInPage;
    await setUp();
    void background.main();
    if (hasInPage) await vi.waitFor(() => expect(scripts).toHaveLength(1));
  });

  it("withdrawing stops the request and the trigger, and keeps the settings", async () => {
    const events = await startDraft();
    expect(await ask({ type: "consent.withdraw" })).toEqual({ v: 1, ok: true, data: {} });

    await vi.waitFor(() => expect(events.at(-1)).toMatchObject(STOPPED));
    await vi.waitFor(() => expect(scripts).toEqual([]));
    expect(pageSignal.mock.calls.length > 0).toBe(hasInPage);
    expect(Object.keys(await rawRecords("state")).toSorted()).toEqual([
      "provider:openai",
      "settings",
    ]);
    expect(await ask({ type: "data.list" })).toMatchObject({
      data: { consent: null, settings: { activeProvider: "openai" } },
    });
  });

  it("deleting everything stops the request, and nothing is left or comes back", async () => {
    const events = await startDraft();
    expect(await ask({ type: "data.delete-all" })).toEqual({ v: 1, ok: true, data: {} });

    await vi.waitFor(() => expect(events.at(-1)).toMatchObject(STOPPED));
    // What the end of the request sets off, such as counts and a note, has had its time.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect({ ...(await rawRecords("state")), ...(await rawRecords("vault")) }).toEqual({});
    expect(area.contents()).toEqual({});
    expect(access).toEqual([]);
    expect(scripts).toEqual([]);
    expect(network).toHaveBeenCalledOnce();
    expect(await ask({ type: "state.get" })).toMatchObject({
      data: { consent: "missing", mode: null, destination: null },
    });
  });

  describe("agreeing in one tab while another one deletes everything (review L4)", () => {
    /** Holds the deletion where writes are stopped and nothing is erased yet. */
    async function holdDeletion() {
      const { remove } = area.area;
      let goOn: (works: boolean) => void = () => undefined;
      const held = new Promise<boolean>((resolve) => (goOn = resolve));
      const erase = vi.spyOn(area.area, "remove").mockImplementation(async (keys) => {
        if (!(await held)) throw new Error("made up");
        await remove(keys);
      });
      const deletion = ask({ type: "data.delete-all" });
      await vi.waitFor(() => expect(erase).toHaveBeenCalled());
      let hasAgreed = false;
      const agreement = ask({
        type: "consent.agree",
        disclosureVersion: DISCLOSURE_VERSION,
      }).then((answer) => {
        hasAgreed = true;
        return answer;
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(hasAgreed).toBe(false);
      return { goOn, deletion, agreement };
    }
    /** What a request that was running wants to store at its end. */
    const lateWrite = () =>
      createStateRepository({ onWrite: () => Promise.resolve() }).addUsage({
        ...{ date: "2026-12-24", event: "request_completed" },
        ...{ providerType: "openai", outcome: "completed" },
      });

    it("waits for the end of the deletion, and nothing old is stored meanwhile", async () => {
      const { goOn, deletion, agreement } = await holdDeletion();
      await expect(lateWrite()).rejects.toThrow("WritesStopped");
      goOn(true);

      expect(await deletion).toEqual({ v: 1, ok: true, data: {} });
      expect(await agreement).toEqual({ v: 1, ok: true, data: {} });
      expect(Object.keys(await rawRecords("state"))).toEqual(["consent"]);
      expect(await rawRecords("vault")).toEqual({});
      expect(await ask({ type: "mode.set", mode: "side-panel" })).toMatchObject({ ok: true });
    });

    it("counts too if the deletion fails, and what is left can still be used", async () => {
      const { goOn, deletion, agreement } = await holdDeletion();
      goOn(false);

      expect(await deletion).toMatchObject({ ok: false });
      expect(await agreement).toEqual({ v: 1, ok: true, data: {} });
      expect(await ask({ type: "data.list" })).toMatchObject({
        data: { consent: { version: DISCLOSURE_VERSION }, settings: { activeProvider: "openai" } },
      });
      await lateWrite();
    });
  });

  it("after agreeing again, Luddy starts from nothing", async () => {
    await ask({ type: "data.delete-all" });
    expect(
      await ask({ type: "consent.agree", disclosureVersion: DISCLOSURE_VERSION }),
    ).toMatchObject({ ok: true });
    expect(Object.keys(await rawRecords("state"))).toEqual(["consent"]);
    expect(await ask({ type: "mode.set", mode: "side-panel" })).toMatchObject({ ok: true });
  });
});
