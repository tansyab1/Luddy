/** Drafting through everything that `background.ts` wires. Only Chrome and the network are made up. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import background from "@/entrypoints/background";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import type { JobEvent } from "@/shared/messaging/contracts";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { storedDestination } from "@/features/providers/application/stored-destination";
import { openai } from "../mock-provider/formats/openai";
import { accessEvents, noScripts } from "../setup/chrome-in-page";
import { createFakePort } from "../setup/fake-port";
import { useEmptyDatabase } from "../setup/indexed-db";
import { createFakeSessionArea } from "../setup/session-area";

/** The default of one second is too short for the first job of a file on a busy machine. */
const WAIT = { timeout: 4_000 };
const readModelFact = () => Promise.resolve("unknown" as const);

const ORIGIN = "https://api.openai.com";
const TAB = 7;
const DRAFTS = { insight: "A thought.", question: "A question?", counterpoint: "Another view." };
const sender = {
  id: "luddy",
  origin: "chrome-extension://luddy",
  url: "chrome-extension://luddy/sidepanel.html",
} as chrome.runtime.MessageSender;

const connect = vi.fn<(listener: (port: chrome.runtime.Port) => void) => void>();
const message =
  vi.fn<
    (
      listener: (
        message: unknown,
        sender: chrome.runtime.MessageSender,
        answer: (response: unknown) => void,
      ) => boolean,
    ) => void
  >();
const installed = vi.fn<(listener: (details: { reason: string }) => void) => void>();
const signal = vi.fn(() => Promise.resolve());
const network = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const state = createStateRepository({ onWrite: () => Promise.resolve() });
let area = createFakeSessionArea().area;

/** The model answers with this content. */
const answerWith = (content: unknown) =>
  network.mockImplementation((_url, { body }) => {
    const request = {
      method: "POST",
      path: "/v1/responses",
      body: JSON.parse(body as string) as unknown,
    };
    const reply = openai.answer(request, { content, sources: [], end: "complete" });
    return Promise.resolve(
      new Response(reply.chunks.join(""), {
        status: reply.status,
        headers: { "content-type": reply.contentType },
      }),
    );
  });
const agree = () =>
  state.saveConsent({ version: DISCLOSURE_VERSION, agreedAt: "2026-12-24T10:00:00.000Z" });

async function connectProvider() {
  const vault = createVault({ session: area, onWrite: () => Promise.resolve() });
  const config = { type: "openai", model: "model-a", baseUrl: ORIGIN, jsonMode: "schema" } as const;
  await state.saveProvider({ ...config, lastTestedAt: null });
  await state.updateSettings({ activeProvider: "openai" });
  await vault.putSecret("provider:openai", {
    value: "made-up-words-for-a-test-wxyz",
    origin: ORIGIN,
    keyMode: "stored",
  });
}

/** Runs one job and gives its last event. */
async function draft(from = sender): Promise<JobEvent> {
  const line = await storedDestination({ state, readModelFact });
  const { worker, screen } = createFakePort(from);
  const events: JobEvent[] = [];
  screen.onMessage.addListener((event: JobEvent) => void events.push(event));
  connect.mock.lastCall?.[0](worker);
  screen.postMessage({
    v: 1,
    requestId: "request-1",
    destinationId: line.isReady ? line.destinationId : "none",
    ...(from === sender && { tabId: TAB }),
    kind: "draft",
    task: "comment",
    source: {
      origin: "pasted",
      text: "A made-up post.",
      target: null,
      comments: [],
      isShortened: false,
      hasMedia: false,
    },
  });
  return vi.waitFor(() => {
    const last = events.at(-1);
    if (last?.type !== "result" && last?.type !== "error") throw new Error("still running");
    return last;
  }, WAIT);
}
const ask = (fields: object, from = sender) =>
  new Promise((resolve) => message.mock.lastCall?.[0]({ v: 1, ...fields }, from, resolve));
const PAGE = "https://www.linkedin.com";
const page = {
  ...{ id: "luddy", origin: PAGE, url: `${PAGE}/feed/`, frameId: 0 },
  tab: { id: TAB, url: `${PAGE}/feed/` },
} as chrome.runtime.MessageSender;

beforeEach(async () => {
  useEmptyDatabase();
  area = createFakeSessionArea().area;
  network.mockReset();
  signal.mockClear();
  answerWith(DRAFTS);
  vi.stubGlobal("fetch", network);
  vi.stubGlobal("chrome", {
    runtime: {
      id: "luddy",
      sendMessage: signal,
      onConnect: { addListener: connect },
      onMessage: { addListener: message },
      onInstalled: { addListener: installed },
    },
    permissions: { contains: () => Promise.resolve(true), ...accessEvents },
    scripting: noScripts,
    storage: { session: area },
    tabs: {
      ...{ query: () => Promise.resolve([]), sendMessage: () => Promise.resolve() },
      create: () => Promise.resolve({}),
    },
    contextMenus: {
      onClicked: { addListener: vi.fn() },
      create: vi.fn(),
      removeAll: (done: () => void) => done(),
    },
    sidePanel: { open: vi.fn(), setPanelBehavior: () => Promise.resolve() },
  });
  await connectProvider();
  void background.main();
});

describe("drafting in the worker", () => {
  it("sends one request, and the panel can read the drafts afterwards", async () => {
    await agree();

    const event = await draft();

    expect(event).toMatchObject({
      type: "result",
      result: { kind: "draft", drafts: [{ text: "A thought." }, {}, {}] },
    });
    expect(network).toHaveBeenCalledOnce();
    expect(network.mock.lastCall?.[0]).toBe(`${ORIGIN}/v1/responses`);
    expect(await ask({ type: "workspace.get", tabId: TAB })).toMatchObject({
      ok: true,
      data: { workspace: { draftSet: { isUsed: false, drafts: [{ editedText: null }, {}, {}] } } },
    });
  });

  it("a malformed answer is E9, after one request", async () => {
    await agree();
    answerWith({ insight: "Only one." });

    expect(await draft()).toMatchObject({
      type: "error",
      error: { code: "E9", provider: "openai" },
    });
    expect(network).toHaveBeenCalledOnce();
    expect(await ask({ type: "workspace.get", tabId: TAB })).toMatchObject({
      data: { workspace: null },
    });
  });

  it("tells an open panel of drafts that were made in the page (R-033)", async () => {
    await agree();
    await state.updateSettings({ mode: "in-page" });
    // Each set counts as a request and as a set shown, and the page with the counts hears of both.
    const COUNTS = 2;
    await draft();
    await vi.waitFor(() => expect(signal).toHaveBeenCalledTimes(COUNTS));

    expect(await draft(page)).toMatchObject({ type: "result" });
    await vi.waitFor(() => expect(signal).toHaveBeenCalledTimes(COUNTS + 1 + COUNTS));
    expect(signal).toHaveBeenLastCalledWith({ v: 1, type: "state.changed" });
  });

  it("without consent nothing is sent", async () => {
    expect(await draft()).toMatchObject({
      type: "error",
      error: { code: "policy", reason: "consent_missing" },
    });
    expect(network).not.toHaveBeenCalled();
  });
});

describe("what is counted (AC-025e)", () => {
  const install = (reason: string) => installed.mock.lastCall?.[0]({ reason });
  const counted = async () => {
    const usage = await state.readUsage();
    if (usage.status !== "ok") throw new Error(`the counts are ${usage.status}`);
    return Object.fromEntries(usage.value.map(({ event, count }) => [event, count]));
  };

  it("one set within 24 hours, one use of it as inserted, and an update changes nothing", async () => {
    install("install");
    await vi.waitFor(async () => expect(await counted()).toEqual({ installed: 1 }), WAIT);
    await agree();
    await state.updateSettings({ mode: "in-page" });
    const event = await draft();
    const setId = event.type === "result" && event.result.kind === "draft" && event.result.setId;
    await ask({ type: "draft.used", setId, how: "insert" }, page);
    await ask({ type: "draft.used", tabId: TAB, setId, how: "copy" });

    const expected = {
      ...{ installed: 1, suggestions_shown: 1, request_completed: 1, draft_inserted: 1 },
    };
    await vi.waitFor(async () => expect(await counted()).toEqual(expected), WAIT);
    await vi.waitFor(
      async () =>
        expect(await state.readActivation()).toMatchObject({
          value: { activatedWithin24h: "yes", installedAt: expect.any(String) as string },
        }),
      WAIT,
    );
    const before = await state.readActivation();
    install("update");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await state.readActivation()).toEqual(before);
    expect(await counted()).toEqual(expected);
  });
});

describe("what the card in LinkedIn's page learns (R-020)", () => {
  const viewState = () => ask({ type: "page.view-state" }, page);
  const inPage = () => state.updateSettings({ mode: "in-page" });

  it("the destination and the budget, and no key, endpoint path or voice", async () => {
    await agree();
    await inPage();
    const answer = await viewState();
    expect(answer).toEqual({
      ...{ v: 1, ok: true },
      data: {
        destination: {
          destinationId: expect.any(String) as string,
          ...{ providerLabel: "OpenAI", model: "model-a", icon: "cloud" },
          draftText: expect.stringContaining("OpenAI, model-a") as string,
          researchText: expect.any(String) as string,
        },
        textBudget: { maxChars: expect.any(Number) as number, maxBytes: null },
        pendingIntentId: null,
      },
    });
    expect(JSON.stringify(answer)).not.toMatch(/made-up-words|wxyz|\/v1|voice|sample/i);
    expect(network).not.toHaveBeenCalled();
  });

  it("nothing to send to, as long as no provider is connected", async () => {
    await agree();
    await inPage();
    await state.updateSettings({ activeProvider: null });
    expect(await viewState()).toMatchObject({
      ok: true,
      data: { destination: null, textBudget: null },
    });
  });

  it.each([
    ["consent", inPage, "consent_missing"],
    ["in-page mode", agree, "mode_off"],
  ])("nothing without %s (AC-002b)", async (_, prepare, reason) => {
    await prepare();
    expect(await viewState()).toMatchObject({ ok: false, error: { code: "policy", reason } });
  });
});
