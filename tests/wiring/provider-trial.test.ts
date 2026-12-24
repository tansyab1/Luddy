/** Changing a provider that works, through the whole worker. Only Chrome and the network are made up. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import background from "@/entrypoints/background";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import type { Destination, JobEvent } from "@/shared/messaging/contracts";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { openai } from "../mock-provider/formats/openai";
import { accessEvents, noScripts } from "../setup/chrome-in-page";
import { createFakePort } from "../setup/fake-port";
import { rawRecords, useEmptyDatabase } from "../setup/indexed-db";
import { createFakeSessionArea } from "../setup/session-area";

const OPENAI = "https://api.openai.com";
const OLD_KEY = "made-up-old-words-abcd";
const NEW_KEY = "made-up-new-words-wxyz";
const KEY_ID = "provider:openai";

const app = {
  id: "luddy",
  origin: "chrome-extension://luddy",
  url: "chrome-extension://luddy/app.html",
  frameId: 0,
  tab: { id: 1, url: "chrome-extension://luddy/app.html" },
} as chrome.runtime.MessageSender;

type Answer = (response: unknown) => void;
type OnMessage = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  answer: Answer,
) => boolean;
const connect = vi.fn<(listener: (port: chrome.runtime.Port) => void) => void>();
const message = vi.fn<(listener: OnMessage) => void>();
const network = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const state = createStateRepository({ onWrite: () => Promise.resolve() });
let session = createFakeSessionArea();

const newVault = () => createVault({ session: session.area, onWrite: () => Promise.resolve() });
const ask = async <T>(fields: object): Promise<T> => {
  const response = await new Promise((resolve) =>
    message.mock.lastCall?.[0]({ v: 1, ...fields }, app, resolve),
  );
  expect(response).toMatchObject({ ok: true });
  return (response as { data: T }).data;
};

const works = () =>
  network.mockImplementation((_url, { body }) => {
    const request = {
      method: "POST",
      path: "/v1/responses",
      body: JSON.parse(body as string) as unknown,
    };
    const { chunks, contentType, status } = openai.answer(request, {
      content: { ok: true },
      sources: [],
      end: "complete",
    });
    const headers = { "content-type": contentType };
    return Promise.resolve(new Response(chunks.join(""), { status, headers }));
  });
const refusesTheKey = () =>
  network.mockImplementation(() => Promise.resolve(new Response(null, { status: 401 })));
const neverAnswers = () =>
  network.mockImplementation(
    (_url, { signal }) =>
      new Promise((_, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason as Error), { once: true });
      }),
  );
/** Where each request went, with which key and model. */
const sent = () =>
  network.mock.calls.map(([url, { headers, body }]) => ({
    origin: new URL(url).origin,
    key: new Headers(headers).get("authorization"),
    model: (JSON.parse(body as string) as { model: string }).model,
  }));

type Change = Readonly<{ model?: string; key?: string | null; keyMode?: "stored" | "session" }>;

/** What the screen sends for "Test connection": the provider, its key and the test. */
async function startTest({ model = "model-b", key = NEW_KEY, keyMode = "stored" }: Change = {}) {
  const { destination } = await ask<{ destination: Destination }>({
    type: "settings.save-provider",
    provider: "openai",
    model,
    baseUrl: OPENAI,
  });
  if (key) await ask({ type: "secret.set", id: KEY_ID, value: key, keyMode, baseUrl: OPENAI });
  const { worker, screen } = createFakePort(app);
  const events: JobEvent[] = [];
  screen.onMessage.addListener((event: JobEvent) => void events.push(event));
  connect.mock.lastCall?.[0](worker);
  const { destinationId } = destination;
  screen.postMessage({
    v: 1,
    requestId: "request-1",
    destinationId,
    kind: "test",
    target: "openai",
  });
  return { screen, events };
}
async function test(change?: Change): Promise<JobEvent["type"] | undefined> {
  const { events } = await startTest(change);
  return vi.waitFor(() => {
    const type = events.at(-1)?.type;
    if (type !== "result" && type !== "error") throw new Error("still running");
    return type;
  });
}

/** What the active provider would send with now, as a newly started worker reads it. */
async function activeSetup() {
  const provider = await state.readProvider("openai");
  const key = await newVault().withSecret(KEY_ID, OPENAI, (secret) => Promise.resolve(secret));
  return { model: provider.status === "ok" ? provider.value.model : null, key };
}
const OLD_SETUP = { model: "model-a", key: OLD_KEY };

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
  works();
  expect(await test({ model: OLD_SETUP.model, key: OLD_KEY })).toBe("result");
  await ask({ type: "settings.use-provider", provider: "openai" });
  network.mockClear();
});

describe("a provider that works stays as it is", () => {
  it.each(["stored", "session"] as const)(
    "after a test that fails with a new %s key",
    async (keyMode) => {
      refusesTheKey();

      expect(await test({ keyMode })).toBe("error");
      expect(sent()).toEqual([{ origin: OPENAI, key: `Bearer ${NEW_KEY}`, model: "model-b" }]);
      expect(await activeSetup()).toEqual(OLD_SETUP);
    },
  );

  it("after a test that the user cancels", async () => {
    neverAnswers();
    const { screen } = await startTest();
    await vi.waitFor(() => expect(network).toHaveBeenCalled());
    screen.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(await activeSetup()).toEqual(OLD_SETUP);
  });

  it("after Chrome stops the worker in the middle of a test, and that key can be tested again", async () => {
    neverAnswers();
    await startTest();
    await vi.waitFor(() => expect(network).toHaveBeenCalled());
    void background.main();

    expect(await activeSetup()).toEqual(OLD_SETUP);
    works();
    expect(await test({ key: null })).toBe("result");
    expect(await activeSetup()).toEqual({ model: "model-b", key: NEW_KEY });
  });
});

it("two pages: an untested key never becomes active through the test of another one", async () => {
  let answer = () => {};
  network.mockImplementation((_url, { body }) => {
    const request = {
      method: "POST",
      path: "/v1/responses",
      body: JSON.parse(body as string) as unknown,
    };
    const end = { content: { ok: true }, sources: [], end: "complete" } as const;
    const { chunks, contentType, status } = openai.answer(request, end);
    const headers = { "content-type": contentType };
    return new Promise((resolve) => {
      answer = () => resolve(new Response(chunks.join(""), { status, headers }));
    });
  });
  const { events } = await startTest({ key: NEW_KEY });
  await vi.waitFor(() => expect(network).toHaveBeenCalled());
  const fields = { provider: "openai", model: "model-b", baseUrl: OPENAI };
  await ask({ type: "settings.save-provider", ...fields });
  const second = { value: "made-up-untested-words", keyMode: "stored", baseUrl: OPENAI };
  await ask({ type: "secret.set", id: KEY_ID, ...second });
  answer();
  await vi.waitFor(() => expect(events.at(-1)?.type).toBe("error"));

  expect(await activeSetup()).toEqual(OLD_SETUP);
});

describe("after a test that works", () => {
  it.each(["stored", "session"] as const)(
    "the new model and the new %s key replace the old ones, and nothing of the test is left",
    async (keyMode) => {
      expect(await test({ keyMode })).toBe("result");

      expect(await activeSetup()).toEqual({ model: "model-b", key: NEW_KEY });
      const records = { ...(await rawRecords("vault")), ...(await rawRecords("state")) };
      // The counts hold no setup, and they may be written a moment later.
      const kept = Object.keys(records).filter((key) => !key.startsWith("usage:"));
      expect(kept.toSorted()).toEqual([
        "consent",
        "provider:openai",
        "secret:provider:openai",
        "settings",
        "vault-key",
      ]);
      expect(Object.keys(session.contents()).filter((key) => key.includes("trial"))).toEqual([]);
    },
  );

  it("of the model only, the saved key stays", async () => {
    expect(await test({ key: null })).toBe("result");

    expect(sent()).toEqual([{ origin: OPENAI, key: `Bearer ${OLD_KEY}`, model: "model-b" }]);
    expect(await activeSetup()).toEqual({ model: "model-b", key: OLD_KEY });
  });
});
