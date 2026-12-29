/** Choosing where Research searches, through the whole worker. Only Chrome and the network are made up. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import background from "@/entrypoints/background";
import { serviceTestDestinationId } from "@/features/research/domain/search-service";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import type { JobEvent, PublicState, ResponseData } from "@/shared/messaging/contracts";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { accessEvents, noScripts } from "../setup/chrome-in-page";
import { createFakePort } from "../setup/fake-port";
import { rawRecords, useEmptyDatabase } from "../setup/indexed-db";
import { createFakeSessionArea } from "../setup/session-area";

/** The default of one second is too short for the first job of a file on a busy machine. */
const WAIT = { timeout: 4_000 };
const TAVILY = "https://api.tavily.com";
const KEY_ID = "search:tavily";
const OLD_KEY = "made-up-old-words-abcd";
const NEW_KEY = "made-up-new-words-wxyz";

const senderAt = (page: string) =>
  ({
    id: "luddy",
    origin: "chrome-extension://luddy",
    url: `chrome-extension://luddy/${page}`,
    frameId: 0,
  }) as chrome.runtime.MessageSender;
const APP = senderAt("app.html");
const PANEL = senderAt("sidepanel.html");

type OnMessage = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  answer: (response: unknown) => void,
) => boolean;
type Answer = { ok: true; data: object } | { ok: false; error: object };
const connect = vi.fn<(listener: (port: chrome.runtime.Port) => void) => void>();
const message = vi.fn<(listener: OnMessage) => void>();
const network = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const state = createStateRepository({ onWrite: () => Promise.resolve() });
let session = createFakeSessionArea();

const answerTo = (fields: object, sender = APP) =>
  new Promise<Answer>((resolve) => {
    message.mock.lastCall?.[0]({ v: 1, ...fields }, sender, (answer) => resolve(answer as Answer));
  });
const ask = async <T>(fields: object, sender = APP): Promise<T> => {
  const answer = await answerTo(fields, sender);
  if (!answer.ok) throw new Error(`refused: ${JSON.stringify(answer.error)}`);
  return answer.data as T;
};
const answers = (status: number) =>
  network.mockImplementation(() => Promise.resolve(new Response("{}", { status })));

const saveKey = (value: string, change: object = {}) =>
  ask({ type: "secret.set", id: KEY_ID, value, keyMode: "stored", ...change });

function startTest() {
  const { worker, screen } = createFakePort(APP);
  const events: JobEvent[] = [];
  screen.onMessage.addListener((event: JobEvent) => void events.push(event));
  connect.mock.lastCall?.[0](worker);
  screen.postMessage({
    ...{ v: 1, requestId: "request-1", kind: "test", target: "tavily" },
    destinationId: serviceTestDestinationId("tavily"),
  });
  return { screen, events };
}
const endOf = (events: readonly JobEvent[]) =>
  vi.waitFor(() => {
    const last = events.at(-1);
    if (last?.type !== "result" && last?.type !== "error") throw new Error("still running");
    return last;
  }, WAIT);
const saveAndTest = async (key: string) => {
  await saveKey(key);
  return endOf(startTest().events);
};

const settings = () => ask<ResponseData<"settings.get">>({ type: "settings.get" });
const search = async () => (await ask<PublicState>({ type: "state.get", tabId: 1 }, PANEL)).search;
const setSource = (source: string) => answerTo({ type: "settings.set-search-source", source });
const accept = (service: string, sender = PANEL) =>
  answerTo({ type: "settings.accept-search-notice", service }, sender);
const savedKey = () =>
  createVault({ session: session.area, onWrite: () => Promise.resolve() }).withSecret(
    KEY_ID,
    TAVILY,
    (key) => Promise.resolve(key),
  );
const useProvider = async (type: "openai" | "anthropic" | "gemini") => {
  const baseUrl = `https://${type}.example`;
  await state.saveProvider({ type, model: "model-a", baseUrl, jsonMode: null, lastTestedAt: null });
  await ask({ type: "settings.use-provider", provider: type });
};

beforeEach(async () => {
  useEmptyDatabase();
  session = createFakeSessionArea();
  network.mockReset();
  vi.stubGlobal("fetch", network);
  vi.stubGlobal("chrome", {
    runtime: {
      id: "luddy",
      sendMessage: () => Promise.resolve(),
      onConnect: { addListener: connect },
      onMessage: { addListener: message },
      onInstalled: { addListener: vi.fn() },
    },
    permissions: { contains: () => Promise.resolve(true), ...accessEvents },
    scripting: noScripts,
    storage: { session: session.area },
    tabs: { query: () => Promise.resolve([]), sendMessage: () => Promise.resolve() },
    contextMenus: { onClicked: { addListener: vi.fn() } },
    sidePanel: { open: vi.fn(), setPanelBehavior: () => Promise.resolve() },
  });
  await state.saveConsent({ version: DISCLOSURE_VERSION, agreedAt: "2026-12-24T10:00:00.000Z" });
  void background.main();
  answers(200);
  await useProvider("openai");
});

describe("the key of a search service", () => {
  it("a test that works asks for the usage only, and the service becomes the source (AC-029a)", async () => {
    expect(await saveAndTest(NEW_KEY)).toMatchObject({
      result: { kind: "test", target: "tavily" },
    });

    expect(network.mock.calls.map(([url, { method }]) => `${method} ${url}`)).toEqual([
      `GET ${TAVILY}/usage`,
    ]);
    expect(new Headers(network.mock.calls[0]?.[1].headers).get("authorization")).toBe(
      `Bearer ${NEW_KEY}`,
    );
    expect(await search()).toEqual({
      source: "tavily",
      service: "tavily",
      label: "Tavily",
      needsNotice: true,
    });
    expect(await settings()).toMatchObject({
      searchSource: "tavily",
      searchSecrets: [{ id: KEY_ID, status: "ok", last4: "wxyz" }],
      triedSearchSecrets: [],
    });
    expect(await savedKey()).toBe(NEW_KEY);
  });

  it("a refused key changes neither the source nor the key that works (AC-029b)", async () => {
    await saveAndTest(OLD_KEY);
    await setSource("native");
    answers(401);

    expect(await saveAndTest(NEW_KEY)).toMatchObject({ error: { code: "E1", provider: "tavily" } });
    expect(await savedKey()).toBe(OLD_KEY);
    expect(await settings()).toMatchObject({
      searchSource: "native",
      triedSearchSecrets: [{ id: KEY_ID, last4: "wxyz" }],
    });
  });

  it("a key that is entered while another one is tested is not taken for tested", async () => {
    let answer = () => {};
    network.mockImplementation(
      () => new Promise((resolve) => (answer = () => resolve(new Response("{}")))),
    );
    await saveKey(OLD_KEY);
    const { events } = startTest();
    await vi.waitFor(() => expect(network).toHaveBeenCalled());
    // The queue of the setup is free while the network is waited for.
    await saveKey(NEW_KEY);
    answer();

    expect(await endOf(events)).toMatchObject({ error: { code: "E9", reason: "trial_changed" } });
    expect(await settings()).toMatchObject({ searchSource: "none", searchSecrets: [] });
  });

  it("a cancelled test changes nothing", async () => {
    network.mockImplementation(() => new Promise(() => undefined));
    await saveKey(NEW_KEY);
    const { screen } = startTest();
    await vi.waitFor(() => expect(network).toHaveBeenCalled());
    screen.disconnect();

    expect(await settings()).toMatchObject({ searchSource: "none", searchSecrets: [] });
  });

  it("is never bound to an address that a screen names", async () => {
    expect(
      await answerTo({
        ...{ type: "secret.set", id: KEY_ID, value: NEW_KEY, keyMode: "stored" },
        baseUrl: "https://other.example",
      }),
    ).toMatchObject({ ok: false, error: { reason: "address_changed" } });
    expect(Object.keys(await rawRecords("vault"))).toEqual([]);
  });

  it("without a key there is nothing to test", async () => {
    expect(await endOf(startTest().events)).toMatchObject({ error: { code: "E1" } });
    expect(network).not.toHaveBeenCalled();
  });

  it("removing it takes the service away, and claims are only listed (AC-029c)", async () => {
    await saveAndTest(NEW_KEY);
    await ask({ type: "secret.delete", id: KEY_ID });

    expect(await settings()).toMatchObject({ searchSource: "none", searchSecrets: [] });
    const { destination } = await ask<PublicState>({ type: "state.get" });
    expect(destination?.researchText).toContain("No web search: claims only.");
    expect(Object.keys(await rawRecords("vault")).filter((key) => key.includes("tavily"))).toEqual(
      [],
    );
  });

  it("removing it leaves another source as it is", async () => {
    await saveAndTest(NEW_KEY);
    await setSource("native");
    await ask({ type: "secret.delete", id: KEY_ID });

    expect((await settings()).searchSource).toBe("native");
  });
});

describe("the source", () => {
  it("can be the provider's own search, and none", async () => {
    expect(await setSource("native")).toMatchObject({ ok: true });
    expect((await search()).source).toBe("native");
    expect(await setSource("none")).toMatchObject({ ok: true });
    expect((await search()).source).toBe("none");
  });

  it("cannot be a search that the provider does not have, or a service without a key", async () => {
    await useProvider("gemini");
    for (const source of ["native", "tavily"]) {
      expect(await setSource(source)).toMatchObject({ ok: false });
    }
    expect((await settings()).searchSource).toBe("none");
  });
});

describe("the first-search notice", () => {
  it("is accepted for the service that the user saw, and only from the panel", async () => {
    await setSource("native");
    expect(await search()).toMatchObject({ source: "native", service: "openai" });
    expect(await accept("openai", APP)).toMatchObject({ ok: false });
    expect((await search()).needsNotice).toBe(true);
    expect(await accept("openai")).toMatchObject({ ok: true });
    expect((await search()).needsNotice).toBe(false);
  });

  it("is refused for another service than the one in use", async () => {
    await setSource("native");
    for (const service of ["tavily", "anthropic"]) {
      expect(await accept(service)).toMatchObject({
        ok: false,
        error: { code: "policy", reason: "destination_changed" },
      });
    }
    expect((await search()).needsNotice).toBe(true);
  });

  it("comes back after the source has changed, also if it is changed back", async () => {
    await setSource("native");
    await accept("openai");
    await setSource("none");
    await setSource("native");

    expect((await search()).needsNotice).toBe(true);
  });

  it("stays accepted if the same source is chosen again", async () => {
    await setSource("native");
    await accept("openai");
    await setSource("native");

    expect((await search()).needsNotice).toBe(false);
  });

  it("comes back with another provider, whose own search is another company's", async () => {
    await setSource("native");
    await accept("openai");
    await useProvider("anthropic");
    expect(await search()).toMatchObject({ service: "anthropic", needsNotice: true });
    await useProvider("openai");

    expect((await search()).needsNotice).toBe(true);
  });

  it("stays accepted for a search service when the provider changes", async () => {
    await saveAndTest(NEW_KEY);
    await accept("tavily");
    await useProvider("anthropic");

    expect((await search()).needsNotice).toBe(false);
  });
});
