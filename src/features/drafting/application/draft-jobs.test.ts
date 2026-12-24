import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GenerateRequest, ModelProvider } from "@/features/providers/domain/provider";
import type { DraftChange, PostContext, Workspace } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import type { JobContext, JobDestination } from "@/shared/messaging/jobs";
import { createSessionStore, type SessionStore } from "@/shared/storage/session-store";
import { createFakeSessionArea } from "../../../../tests/setup/session-area";
import { createDraftJobs } from "./draft-jobs";

const TAB = 7;
const post: PostContext = {
  origin: "pasted",
  text: "A made-up post.",
  target: null,
  comments: [],
  isShortened: false,
  hasMedia: false,
};
const TEXTS = { insight: "A thought.", question: "A question?", counterpoint: "Another view." };
const confirmed: JobDestination = {
  destinationId: "shown",
  providerType: "openai",
  model: "model-a",
  // Not the address of any provider, so that no constant can take its place.
  baseUrl: "https://confirmed.invalid/v1",
  isLoopback: false,
  hasKey: true,
  modelFact: "unknown",
  jsonMode: "schema",
};

const generate = vi.fn<ModelProvider["generate"]>();
const send = vi.fn();
const store = vi.fn();
const report = vi.fn();
const lend = vi.fn();
const { signal } = new AbortController();
const context = { signal, report, send, store } as unknown as JobContext;
const adapter: ModelProvider = {
  capabilities: { nativeSearch: true, jsonMode: "schema" },
  generate,
  test: vi.fn(),
};
const base = { v: 1, requestId: "request-1", destinationId: "shown", tabId: TAB } as const;

let session: SessionStore;
const jobs = () =>
  createDraftJobs({ providers: new Map([["openai", adapter]]), withKeyOf: lend, session });
const draft = (source = post, extra: { intentId?: string } = {}) =>
  jobs().draft(
    {
      from: "panel",
      tabId: TAB,
      request: { ...base, kind: "draft", task: "comment", source, ...extra },
    },
    context,
  );
const adjust = (draftId: string, text: string, change: DraftChange = { kind: "shorten" }) =>
  jobs().adjust(
    {
      from: "panel",
      tabId: TAB,
      request: { ...base, kind: "adjust", draftId, text, change, source: post },
    },
    context,
  );
const answerWith = (answer: unknown) =>
  generate.mockResolvedValue({ text: JSON.stringify(answer), stopReason: "complete" });
const workspace = async (): Promise<Workspace> => {
  const stored = await session.readWorkspace(TAB);
  if (stored.status !== "ok") throw new Error(`the workspace is ${stored.status}`);
  return stored.value;
};
const sentRequest = (): GenerateRequest => {
  const [request] = generate.mock.lastCall ?? [];
  if (!request) throw new Error("nothing was sent");
  return request;
};

beforeEach(() => {
  vi.resetAllMocks();
  session = createSessionStore(createFakeSessionArea().area);
  lend.mockReturnValue("the key lender");
  send.mockImplementation((request: (signal: AbortSignal, to: JobDestination) => unknown) =>
    request(signal, confirmed),
  );
  store.mockImplementation((write: () => unknown) => write());
  answerWith(TEXTS);
});

describe("a draft job", () => {
  it("stores the three drafts of a valid answer and gives them back", async () => {
    const result = await draft();

    expect(result.drafts.map(({ angle, text }) => [angle, text])).toEqual(Object.entries(TEXTS));
    expect(new Set(result.drafts.map(({ draftId }) => draftId)).size).toBe(3);
    expect(await workspace()).toEqual({
      task: "comment",
      source: post,
      draftSet: {
        setId: result.setId,
        isUsed: false,
        drafts: result.drafts.map((one) => ({ ...one, editedText: null })),
      },
      research: null,
    });
    expect(report).toHaveBeenCalledExactlyOnceWith({ type: "progress", step: "drafting" });
  });

  it("sends one request to the destination that the runner has confirmed", async () => {
    await draft();

    expect(generate).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      model: "model-a",
      baseUrl: "https://confirmed.invalid/v1",
      signal,
      withKey: "the key lender",
      modelFact: "unknown",
      jsonMode: "schema",
    });
    expect(lend).toHaveBeenCalledExactlyOnceWith("openai");
    expect(sentRequest().input).toContain("A made-up post.");
  });

  it.each([
    ["is not JSON", "no JSON", "not_json"],
    ["lacks a draft", JSON.stringify({ insight: "One." }), "wrong_shape"],
  ])(
    "an answer that %s gives E9 after one request and stores nothing",
    async (_name, text, reason) => {
      generate.mockResolvedValue({ text, stopReason: "complete" });

      await expect(draft()).rejects.toMatchObject({
        error: { code: "E9", reason, provider: "openai" },
      });
      expect(generate).toHaveBeenCalledOnce();
      expect(store).not.toHaveBeenCalled();
    },
  );

  it("sends and stores only through the runner", async () => {
    const refusal = new AppFailure({ code: "policy", reason: "consent_missing" });
    store.mockRejectedValue(refusal);
    await expect(draft()).rejects.toBe(refusal);
    expect(await session.readWorkspace(TAB)).toEqual({ status: "missing" });

    generate.mockClear();
    send.mockRejectedValue(refusal);
    await expect(draft()).rejects.toBe(refusal);
    expect(generate).not.toHaveBeenCalled();
  });

  it("keeps research about the same post, and drops it with the post", async () => {
    const research = {
      mode: "claims-only",
      researchId: "research-1",
      summary: "A summary.",
      opinions: [],
      inputShortened: false,
      usage: { aiRequests: 1, searches: null },
      claims: [],
      searchFailed: false,
    } as const;
    const earlier: Workspace = {
      task: "comment",
      source: post,
      draftSet: null,
      research: { ...research, opinions: [], claims: [] },
    };
    await session.saveWorkspace(TAB, earlier);

    await draft();
    expect((await workspace()).research).toEqual(research);

    await draft({ ...post, text: "Another made-up post." });
    expect((await workspace()).research).toBeNull();
  });

  it("a text that is too long is E14, and nothing of it is sent or cut", async () => {
    const comments = [{ role: "Commenter 1", text: "A comment." }];

    await expect(
      draft({ ...post, text: "x".repeat(11_995), comments: [...comments] }),
    ).rejects.toMatchObject({ error: { code: "E14" } });
    expect(send).not.toHaveBeenCalled();

    await draft({ ...post, text: "x".repeat(12_000) });
    expect(send).toHaveBeenCalledOnce();
  });

  it("does not leave findings out silently, as long as it cannot use them", async () => {
    await expect(draft(post, { intentId: "intent-1" })).rejects.toMatchObject({
      error: { code: "E9", reason: "not_available" },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it.each(["anthropic", null] as const)("has no adapter for %s", async (providerType) => {
    send.mockImplementation((request: (signal: AbortSignal, to: JobDestination) => unknown) =>
      request(signal, { ...confirmed, providerType }),
    );

    await expect(draft()).rejects.toMatchObject({ error: { code: "E9", reason: "not_available" } });
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("an adjust job", () => {
  it("replaces its draft and keeps the other two, with their edits", async () => {
    const { setId, drafts } = await draft();
    const [first, second, third] = drafts.map(({ draftId }) => draftId) as [string, string, string];
    await session.saveEdit(TAB, { setId, draftId: first, text: "My words." });
    await session.saveEdit(TAB, { setId, draftId: second, text: "My question?" });
    answerWith({ text: "Shorter." });

    const result = await adjust(first, "My words, just typed.");

    expect(result).toEqual({
      kind: "adjust",
      draft: { draftId: first, angle: "insight", text: "Shorter." },
    });
    expect((await workspace()).draftSet?.drafts).toEqual([
      { draftId: first, angle: "insight", text: "Shorter.", editedText: null },
      { draftId: second, angle: "question", text: TEXTS.question, editedText: "My question?" },
      { draftId: third, angle: "counterpoint", text: TEXTS.counterpoint, editedText: null },
    ]);
    expect(report).toHaveBeenLastCalledWith({ type: "progress", step: "adjusting" });
  });

  it("sends the text of the request, not the stored one", async () => {
    const { drafts } = await draft();
    answerWith({ text: "Warmer." });

    await adjust(drafts[0]?.draftId ?? "", "My words, just typed.", {
      kind: "tone",
      tone: "warmer",
    });

    expect(sentRequest().input).toContain("My words, just typed.");
    expect(sentRequest().input).not.toContain(TEXTS.insight);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("a draft that this tab does not have is refused before anything is sent", async () => {
    await draft();
    send.mockClear();

    await expect(adjust("unknown", "Some text.")).rejects.toMatchObject({
      error: { code: "E9", reason: "unknown_draft" },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("does not bring back drafts that were discarded on the way", async () => {
    const { drafts } = await draft();
    generate.mockImplementation(async () => {
      await session.discardWorkspace(TAB);
      return { text: JSON.stringify({ text: "Shorter." }), stopReason: "complete" };
    });

    await expect(adjust(drafts[0]?.draftId ?? "", "Some text.")).rejects.toMatchObject({
      error: { code: "E9", reason: "unknown_draft" },
    });
    expect(await session.readWorkspace(TAB)).toEqual({ status: "missing" });
  });
});
