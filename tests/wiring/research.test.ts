/** Research through everything that `background.ts` wires. Only Chrome and the network are made up. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import background from "@/entrypoints/background";
import { storedDestination } from "@/features/providers/application/stored-destination";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import type { JobEvent } from "@/shared/messaging/contracts";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { ANALYSIS, madeUpAnswer } from "../mock-provider/answers";
import { openai } from "../mock-provider/formats/openai";
import { accessEvents, noScripts } from "../setup/chrome-in-page";
import { createFakePort } from "../setup/fake-port";
import { useEmptyDatabase } from "../setup/indexed-db";
import { createFakeSessionArea } from "../setup/session-area";

/** The default of one second is too short for the first job of a file on a busy machine. */
const WAIT = { timeout: 4_000 };
const ORIGIN = "https://api.openai.com";
const TAB = 7;
const post = {
  origin: "pasted",
  text: "A made-up post with claims.",
  target: null,
  comments: [],
  isShortened: false,
  hasMedia: false,
};
const senderAt = (url: string) =>
  ({ id: "luddy", origin: "chrome-extension://luddy", url }) as chrome.runtime.MessageSender;
const PANEL = senderAt("chrome-extension://luddy/sidepanel.html");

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
const network = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const state = createStateRepository({ onWrite: () => Promise.resolve() });
let area = createFakeSessionArea().area;
const bodies = () =>
  network.mock.calls.map(([, { body }]) => JSON.parse(body as string) as Record<string, unknown>);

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

/** Runs one job and gives all its events. */
async function run(fields: object, sender = PANEL): Promise<readonly JobEvent[]> {
  const line = await storedDestination({ state, readModelFact: () => Promise.resolve("unknown") });
  const { worker, screen } = createFakePort(sender);
  const events: JobEvent[] = [];
  screen.onMessage.addListener((event: JobEvent) => void events.push(event));
  connect.mock.lastCall?.[0](worker);
  screen.postMessage({
    v: 1,
    requestId: "request-1",
    destinationId: line.isReady ? line.destinationId : "none",
    tabId: TAB,
    ...fields,
  });
  return vi.waitFor(() => {
    const last = events.at(-1);
    if (last?.type !== "result" && last?.type !== "error") throw new Error("still running");
    return events;
  }, WAIT);
}

beforeEach(async () => {
  useEmptyDatabase();
  area = createFakeSessionArea().area;
  network.mockReset();
  network.mockImplementation((_url, { body }) => {
    const request = {
      method: "POST",
      path: "/v1/responses",
      body: JSON.parse(body as string) as unknown,
    };
    const reply = openai.answer(request, {
      content: madeUpAnswer(request),
      sources: [{ url: "https://news.example/a", title: "A page" }],
      end: "complete",
    });
    return Promise.resolve(
      new Response(reply.chunks.join(""), { headers: { "content-type": reply.contentType } }),
    );
  });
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
    storage: { session: area },
    tabs: { query: () => Promise.resolve([]), sendMessage: () => Promise.resolve() },
    contextMenus: { onClicked: { addListener: vi.fn() } },
    sidePanel: { open: vi.fn(), setPanelBehavior: () => Promise.resolve() },
  });
  await connectProvider();
  await state.saveConsent({ version: DISCLOSURE_VERSION, agreedAt: "2026-12-24T10:00:00.000Z" });
  void background.main();
});

const claimsOnly = { kind: "research", mode: "claims-only", source: post };

describe("research in the worker", () => {
  it("claims only: one request with the post alone, then the summary and the claims", async () => {
    const events = await run(claimsOnly);

    expect(events.map(({ type }) => type)).toEqual(["progress", "progress", "summary", "result"]);
    expect(events.at(-1)).toMatchObject({
      result: {
        kind: "research",
        research: { mode: "claims-only", claims: ANALYSIS.claims.map(({ text }) => ({ text })) },
      },
    });
    expect(network).toHaveBeenCalledOnce();
    expect(JSON.parse(bodies()[0]?.input as string)).toEqual({ text: post.text });
    expect(bodies()[0]).not.toHaveProperty("tools");
  });

  it("is refused for LinkedIn's page and for the app page", async () => {
    const page = {
      ...senderAt("https://www.linkedin.com/feed/"),
      origin: "https://www.linkedin.com",
      tab: { id: TAB } as chrome.tabs.Tab,
      frameId: 0,
    };
    for (const sender of [page, senderAt("chrome-extension://luddy/app.html")]) {
      expect((await run(claimsOnly, sender)).map(({ type }) => type)).toEqual(["error"]);
    }
    expect(network).not.toHaveBeenCalled();
  });

  const withSearch = { ...claimsOnly, mode: "search" };
  const toolsOf = () => bodies().filter((body) => "tools" in body);

  it("with a search: every claim gets a verdict and its source, in five requests", async () => {
    await state.updateSettings({ searchSource: "native", searchNoticeAcceptedFor: "openai" });
    const events = await run(withSearch);

    expect(events.filter(({ type }) => type === "claim")).toHaveLength(2);
    expect(events.at(-1)).toMatchObject({
      result: {
        research: {
          mode: "search",
          claims: ANALYSIS.claims.map(({ text }) => ({
            text,
            status: "supported",
            sources: [{ url: "https://news.example/a", title: "A page" }],
          })),
          usage: { aiRequests: 5, searches: 2 },
        },
      },
    });
    expect(network).toHaveBeenCalledTimes(5);
    expect(toolsOf().map(({ input }) => JSON.parse(input as string) as unknown)).toEqual(
      ANALYSIS.claims.map(({ text }) => ({ claim: text })),
    );
  });

  it("without the accepted notice nothing is sent (AC-014e)", async () => {
    await state.updateSettings({ searchSource: "native" });

    expect((await run(withSearch)).at(-1)).toMatchObject({
      type: "error",
      error: { code: "policy", reason: "notice_needed" },
    });
    expect(network).not.toHaveBeenCalled();
  });

  it("a notice that was accepted for another provider's search does not count (R-014)", async () => {
    await state.updateSettings({ searchSource: "native", searchNoticeAcceptedFor: "anthropic" });

    expect((await run(withSearch)).at(-1)).toMatchObject({ error: { reason: "notice_needed" } });
    expect(network).not.toHaveBeenCalled();
  });

  it("a search service without a key falls back to claims, and the provider still works", async () => {
    await state.updateSettings({ searchSource: "tavily", searchNoticeAcceptedFor: "tavily" });

    expect((await run(withSearch)).at(-1)).toMatchObject({
      result: { research: { mode: "claims-only", searchFailed: true } },
    });
    expect(network).toHaveBeenCalledOnce();
  });
});

describe("drafts from findings in the worker (AC-027)", () => {
  type Answer = { ok: boolean; data?: { intentId?: string; pendingIntentId?: string } };
  const ask = (fields: object, sender = PANEL) =>
    new Promise<Answer>((resolve) =>
      message.mock.lastCall?.[0]({ v: 1, ...fields }, sender, (one) => resolve(one as Answer)),
    );
  const inPage = {
    ...senderAt("https://www.linkedin.com/feed/"),
    ...{ origin: "https://www.linkedin.com", frameId: 0 },
    tab: { id: TAB, url: "https://www.linkedin.com/feed/" } as chrome.tabs.Tab,
  };
  const wanted = { type: "panel.draft-from-findings", tabId: TAB, includeLinks: false };

  async function research() {
    await state.updateSettings({ searchSource: "native", searchNoticeAcceptedFor: "openai" });
    const last = (await run({ ...claimsOnly, mode: "search" })).at(-1);
    if (last?.type !== "result" || last.result.kind !== "research") throw new Error("no result");
    const { researchId, claims } = last.result.research;
    network.mockClear();
    return { researchId, claimIds: claims.map(({ claimId }) => claimId) };
  }

  it("from the result to the drafts: one request, with the chosen claim only", async () => {
    const { researchId, claimIds } = await research();
    const { data } = await ask({ ...wanted, researchId, claimIds: claimIds.slice(0, 1) });
    expect(network).not.toHaveBeenCalled();
    const job = { kind: "draft", task: "comment", source: post, intentId: data?.intentId };
    expect((await run(job)).at(-1)).toMatchObject({ type: "result", result: { kind: "draft" } });

    expect(network).toHaveBeenCalledOnce();
    const input = bodies()[0]?.input as string;
    expect(input).toContain(ANALYSIS.claims[0]?.text);
    expect(input).not.toContain(ANALYSIS.claims[1]?.text);
    expect(input).not.toContain("news.example");
    // Once only.
    expect((await run(job)).at(-1)).toMatchObject({
      error: { code: "policy", reason: "invalid_request" },
    });
    expect(network).toHaveBeenCalledOnce();
  });

  it("refuses no claim, six claims, one claim twice, and LinkedIn's page", async () => {
    const { researchId, claimIds } = await research();
    const [first = ""] = claimIds;
    const six = Array.from({ length: 6 }, (_, index) => `claim-${index}`);
    for (const wrong of [[], six, [first, first]]) {
      expect(await ask({ ...wanted, researchId, claimIds: wrong })).toMatchObject({
        ...{ ok: false, error: { code: "policy", reason: "invalid_request" } },
      });
    }
    await state.updateSettings({ mode: "in-page" });
    expect(await ask({ ...wanted, researchId, claimIds }, inPage)).toMatchObject({ ok: false });
    expect(await ask({ type: "page.view-state" }, inPage)).toMatchObject({
      data: { pendingIntentId: null },
    });
  });

  it("the page learns the ID of a waiting intent, and no word of a finding", async () => {
    const { researchId, claimIds } = await research();
    await state.updateSettings({ mode: "in-page" });
    const { data } = await ask({ ...wanted, researchId, claimIds });
    const seen = await ask({ type: "page.view-state" }, inPage);
    expect(seen.data?.pendingIntentId).toBe(data?.intentId);
    const words = JSON.stringify(seen);
    for (const secret of [researchId, ...claimIds, "news.example", "Small teams", "A page"]) {
      expect(words, secret).not.toContain(secret);
    }
  });
});
