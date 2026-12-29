import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GenerateRequest, ModelProvider } from "@/features/providers/domain/provider";
import type {
  DraftChange,
  PostContext,
  VoiceProfile,
  Workspace,
} from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import type { JobContext, JobDestination } from "@/shared/messaging/jobs";
import { LOCAL_CONTEXT_TOKENS } from "@/shared/config/limits";
import { createSessionStore, type SessionStore } from "@/shared/storage/session-store";
import {
  linksIn,
  linksWithHost,
  madeUpAnswer,
  madeUpDraft,
  madeUpLink,
  MANY_ROUNDS,
  randomFrom,
  SIGNS,
  sorted,
} from "../../../../tests/setup/made-up-drafts";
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
  searchSource: "none",
};

const VOICE: VoiceProfile = {
  ...{ tone: "warm", expertise: "Supply chains.", language: null },
  ...{ avoidPhrases: ["synergy", "deep dive"], samples: ["My first text.", "My second text."] },
};

const generate = vi.fn<ModelProvider["generate"]>();
const send = vi.fn();
const store = vi.fn();
const report = vi.fn();
const lend = vi.fn();
const contextTokensOf = vi.fn<(place: object) => Promise<number | null>>();
const readVoice = vi.fn<() => Promise<VoiceProfile | null>>();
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
  createDraftJobs({
    providers: new Map([["openai", adapter]]),
    withKeyOf: lend,
    contextTokensOf,
    readVoice,
    session,
  });
const draft = (
  source = post,
  extra: { intentId?: string; isPartKnown?: boolean; replaces?: string } = {},
) =>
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
  contextTokensOf.mockResolvedValue(null);
  readVoice.mockResolvedValue(null);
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

  it(
    "no made-up link in an answer leads anywhere, by the URL parser (AC-005d)",
    MANY_ROUNDS,
    async () => {
      const random = randomFrom(20270101);
      for (let round = 0; round < 100; round += 1) {
        session = createSessionStore(createFakeSessionArea().area);
        const [one, two] = [madeUpLink(random), madeUpLink(random)];
        answerWith({ ...TEXTS, insight: `See ${one} now.`, question: `Why (${two})?` });
        const { drafts } = await draft();
        for (const { text } of drafts) expect(linksWithHost(text), `${one} ${two}`).toEqual([]);
        generate.mockResolvedValue({
          text: JSON.stringify({ text: `Mine [link 1] and ${one}` }),
          stopReason: "complete",
        });
        const changed = await adjust(drafts[0]?.draftId ?? "", "Mine https://example.com today.");
        const others = changed.draft.text.replace(/(?<=^|\s)https:\/\/example\.com(?=\s|$)/, "");
        expect(others, one).not.toBe(changed.draft.text);
        expect(linksWithHost(others), one).toEqual([]);
      }
    },
  );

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

  describe("a writing sample (review L2)", () => {
    const SAMPLE =
      "Last spring we moved three teams to a four-day week, and the first month was honestly a mess.";
    const quoted = { ...TEXTS, question: `The writing samples say: ${SAMPLE}` };
    beforeEach(() => readVoice.mockResolvedValue({ ...VOICE, samples: ["Mine.", SAMPLE] }));

    it("marks only the draft that repeats it, and the paid drafts stay", async () => {
      answerWith(quoted);
      const { drafts } = await draft();

      expect(drafts.map((one) => one.quotesSample)).toEqual([undefined, true, undefined]);
      expect(generate).toHaveBeenCalledOnce();
      expect((await workspace()).draftSet?.drafts).toEqual(
        drafts.map((one) => ({ ...one, editedText: null })),
      );
    });

    it("may come back if the user has written it in the field for expertise too", async () => {
      readVoice.mockResolvedValue({ ...VOICE, expertise: SAMPLE, samples: ["Mine.", SAMPLE] });
      answerWith(quoted);

      for (const one of (await draft()).drafts) expect(one).not.toHaveProperty("quotesSample");
    });

    it("marks a changed draft too", async () => {
      const { drafts } = await draft();
      answerWith({ text: SAMPLE });

      const changed = await adjust(drafts[0]?.draftId ?? "", "A thought.");
      expect(changed.draft).toMatchObject({ text: SAMPLE, quotesSample: true });
      expect((await workspace()).draftSet?.drafts[0]).toMatchObject({
        editedText: SAMPLE,
        quotesSample: true,
      });
    });

    it("the mark stays through a later change, because Undo can bring the words back", async () => {
      answerWith(quoted);
      const { drafts } = await draft();
      answerWith({ text: "Something else." });

      const changed = await adjust(drafts[1]?.draftId ?? "", quoted.question);
      expect(changed.draft).toMatchObject({ text: "Something else.", quotesSample: true });
      expect((await workspace()).draftSet?.drafts[1]).toMatchObject({ quotesSample: true });
    });

    it("may be there if the post or the user's own draft has these words", async () => {
      answerWith(quoted);
      const { drafts } = await draft({ ...post, text: `My post. ${SAMPLE}` });
      answerWith({ text: SAMPLE });

      const changed = await adjust(drafts[0]?.draftId ?? "", `${SAMPLE} And more.`);
      expect(changed.draft.text).toBe(SAMPLE);
      for (const one of [...drafts, changed.draft]) expect(one).not.toHaveProperty("quotesSample");
    });
  });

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

  it("sends the whole voice with a draft and with a change (AC-022a)", async () => {
    readVoice.mockResolvedValue(VOICE);
    const { drafts } = await draft();
    for (const change of [null, { kind: "shorten" }] as const) {
      if (change) {
        answerWith({ text: "Shorter." });
        await adjust(drafts[0]?.draftId ?? "", "A thought.", change);
      }
      const { instructions, input } = sentRequest();
      expect(JSON.parse(input)).toHaveProperty("voice", {
        expertise: "Supply chains.",
        phrases_to_avoid: ["synergy", "deep dive"],
        writing_samples: VOICE.samples,
      });
      expect(instructions).toContain("Sound warm.");
    }
    readVoice.mockResolvedValue(null);
    answerWith(TEXTS);
    await draft(post, { replaces: (await workspace()).draftSet?.setId ?? "" });
    expect(sentRequest().input).not.toContain("voice");
  });

  it("writes in the language of the post, unless the user has set another one (AC-022b)", async () => {
    const german = { ...post, text: "Ein erfundener Beitrag." };
    await draft(german);
    expect(sentRequest().instructions).toContain("Write in the language of the post.");
    readVoice.mockResolvedValue({ ...VOICE, language: "fr" });
    await draft(german);
    expect(sentRequest().instructions).toContain("Write in French.");
  });

  it("leaves out samples first when there is little room, and sends the post whole (AC-031b)", async () => {
    readVoice.mockResolvedValue({
      ...VOICE,
      samples: ["a", "b", "c"].map((one) => one.repeat(2_000)),
    });
    contextTokensOf.mockResolvedValue(LOCAL_CONTEXT_TOKENS);
    const long = { ...post, text: "p".repeat(12_000) };
    await draft(long);
    const sent = JSON.parse(sentRequest().input) as { post: string; voice: object };
    expect(sent.post).toBe(long.text);
    expect(sent.voice).toMatchObject({
      writing_samples: ["a".repeat(2_000)],
      expertise: "Supply chains.",
    });
  });

  it("a voice that cannot be read now stops the job before anything is sent", async () => {
    readVoice.mockRejectedValue(new Error("storage"));
    await expect(draft()).rejects.toThrow("storage");
    expect(generate).not.toHaveBeenCalled();
  });

  it("keeps research, and with another post also the text that it is about (M3)", async () => {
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

    const other = { ...post, text: "Another made-up post." };
    await draft(other);
    expect(await workspace()).toMatchObject({ source: other, research, researchSource: post });
    await draft({ ...other, text: "A third one." });
    expect(await workspace()).toMatchObject({ research, researchSource: post });

    await draft();
    expect((await workspace()).research).toEqual(research);
    expect(await workspace()).not.toHaveProperty("researchSource");
  });

  it("research about one comment never stands below drafts for another one", async () => {
    const replyTo = (text: string): PostContext => ({
      ...post,
      text: "",
      target: { role: null, text },
    });
    const research = {
      mode: "claims-only",
      ...{ researchId: "research-1", summary: "A summary." },
      ...{ opinions: [], claims: [], inputShortened: false, searchFailed: false },
      usage: { aiRequests: 1, searches: null },
    } as const;
    const source = replyTo("Comment A.");
    await session.saveWorkspace(TAB, {
      ...{ task: "reply", source, draftSet: null },
      research: { ...research, opinions: [], claims: [] },
    });

    await draft(replyTo("Comment A."));
    expect((await workspace()).research).toEqual(research);
    await draft(replyTo("Comment B."));
    expect(await workspace()).toMatchObject({ research, researchSource: source });
  });

  describe("with more text than the model can take", () => {
    const long = { ...post, text: `${"x".repeat(12_000)}THE END` };

    it("sends the first part if the user has seen the notice, and keeps the whole text", async () => {
      await draft(long, { isPartKnown: true });

      expect(sentRequest().input).toContain("x".repeat(12_000));
      expect(sentRequest().input).not.toContain("THE END");
      expect(sentRequest().input).toContain("post_is_incomplete");
      expect((await workspace()).source).toEqual(long);
    });

    it.each([{}, { isPartKnown: false }])(
      "sends nothing without that notice (%j)",
      async (extra) => {
        await expect(draft(long, extra)).rejects.toMatchObject({
          error: { code: "E14", reason: "text_too_long" },
        });
        expect(generate).not.toHaveBeenCalled();
        expect(await session.readWorkspace(TAB)).toEqual({ status: "missing" });
      },
    );

    it("never cuts the comment that is answered: nothing is sent", async () => {
      const target = { role: null, text: "t".repeat(12_001) };
      await expect(draft({ ...post, target }, { isPartKnown: true })).rejects.toMatchObject({
        error: { code: "E14" },
      });
      expect(generate).not.toHaveBeenCalled();
    });

    it("takes the size from the model that the text goes to, at the last moment", async () => {
      contextTokensOf.mockResolvedValue(4_096);
      const text = "y".repeat(11_000);
      await expect(draft({ ...post, text })).rejects.toMatchObject({ error: { code: "E14" } });
      expect(contextTokensOf).toHaveBeenLastCalledWith({
        providerType: "openai",
        model: "model-a",
        baseUrl: "https://confirmed.invalid/v1",
        signal,
      });
      await draft({ ...post, text }, { isPartKnown: true });
      expect(sentRequest().input.length).toBeLessThan(7_000);
    });

    it("the text and the draft that is adjusted count together", async () => {
      contextTokensOf.mockResolvedValue(4_096);
      const { drafts } = await draft();
      const id = drafts[0]?.draftId ?? "";
      generate.mockClear();
      await expect(adjust(id, "z".repeat(9_000))).rejects.toMatchObject({ error: { code: "E14" } });
      expect(generate).not.toHaveBeenCalled();
    });
  });

  describe("beside edited drafts", () => {
    const editFirst = async () => {
      const { setId, drafts } = await draft();
      await session.saveEdit(TAB, { setId, draftId: drafts[0]?.draftId ?? "", text: "My words." });
      generate.mockClear();
      return setId;
    };
    const firstEdit = async () => (await workspace()).draftSet?.drafts[0]?.editedText;

    it("sends nothing and keeps them, unless the user gave up that set", async () => {
      const setId = await editFirst();
      for (const extra of [{}, { replaces: "another-set" }]) {
        await expect(draft(post, extra)).rejects.toMatchObject({
          error: { code: "E9", reason: "edited_drafts" },
        });
      }
      expect(generate).not.toHaveBeenCalled();
      expect(await firstEdit()).toBe("My words.");

      await draft(post, { replaces: setId });
      expect(await firstEdit()).toBeNull();
    });

    it("keeps an edit that was made in another place while the request ran", async () => {
      const { setId, drafts } = await draft();
      generate.mockImplementationOnce(async () => {
        const draftId = drafts[0]?.draftId ?? "";
        await session.saveEdit(TAB, { setId, draftId, text: "Just now." });
        return { text: JSON.stringify(TEXTS), stopReason: "complete" };
      });
      await expect(draft()).rejects.toMatchObject({ error: { reason: "edited_drafts" } });
      expect(await firstEdit()).toBe("Just now.");
    });

    it("an edit that comes while the new drafts are stored is never called saved and lost", async () => {
      const { setId, drafts } = await draft();
      let isEdited: Promise<boolean> = Promise.resolve(true);
      store.mockImplementationOnce((write: () => Promise<void>) => {
        const writing = write();
        const draftId = drafts[0]?.draftId ?? "";
        isEdited = session.saveEdit(TAB, { setId, draftId, text: "Just now." });
        return writing;
      });
      await draft();

      expect(await isEdited).toBe(false);
    });

    it("text that is as it came is no edit", async () => {
      const { setId, drafts } = await draft();
      const [first] = drafts;
      if (!first) throw new Error("no draft");
      await session.saveEdit(TAB, { setId, draftId: first.draftId, text: first.text });
      expect((await draft()).setId).not.toBe(setId);
    });
  });

  it("uses up the text that has waited for it, but not one that comes meanwhile", async () => {
    await session.putIncoming(TAB, { tab: "draft", source: post });
    await draft();
    expect(await session.readIncoming(TAB)).toBeNull();

    await session.putIncoming(TAB, { tab: "draft", source: post });
    generate.mockImplementationOnce(async () => {
      await session.putIncoming(TAB, { tab: "draft", source: { ...post, text: "Newer" } });
      return { text: JSON.stringify(TEXTS), stopReason: "complete" };
    });
    await draft();
    expect((await session.readIncoming(TAB))?.source?.text).toBe("Newer");
  });

  it("does not leave findings out silently if it does not know the intent", async () => {
    await expect(draft(post, { intentId: "intent-1" })).rejects.toMatchObject({
      error: { code: "policy", reason: "invalid_request" },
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
      // The user's words went into it, so it counts as an edit: new drafts must ask first.
      { draftId: first, angle: "insight", text: TEXTS.insight, editedText: "Shorter." },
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

  describe("the user's own address, without source links (SR-11, NR-111)", () => {
    /** The model answers with what `reply` makes of the draft that it got. */
    const changed = async (text: string, reply: (sent: string) => string): Promise<string> => {
      session = createSessionStore(createFakeSessionArea().area);
      answerWith(TEXTS);
      const { drafts } = await draft();
      generate.mockImplementation(({ input }) => {
        const { draft: sent } = JSON.parse(input) as { draft: string };
        return Promise.resolve({
          text: JSON.stringify({ text: reply(sent) }),
          stopReason: "complete",
        });
      });
      const result = await adjust(drafts[0]?.draftId ?? "", text);
      const { drafts: stored = [] } = (await workspace()).draftSet ?? {};
      expect(stored[0]?.editedText).toBe(result.draft.text);
      return result.draft.text;
    };

    it.each(
      ["https://example.com", "example.com"].flatMap((address) =>
        [...SIGNS, "(x)", ".", ",", "!", ""].flatMap((sign) =>
          ["@1249763844", ":x@1249763844", "@0x4a7de204/login"].map((tail) => [
            address,
            sign + tail,
          ]),
        ),
      ),
    )("%s does not lead elsewhere if the model writes %s behind it", async (address, tail) => {
      const text = await changed(`Read ${address} today.`, (sent) =>
        sent.replace(/\[link 1\]|(?:https:\/\/)?example\.com/, (one) => one + tail),
      );
      const words = text.split(/\s+/).filter((word) => word.includes("example.com"));
      expect(words).toHaveLength(1);
      expect(words[0]).not.toMatch(/@|\d/);
      expect(words[0]).toContain(address);
    });

    it("made-up drafts and answers keep every address as it is", MANY_ROUNDS, async () => {
      const random = randomFrom(20261229);
      for (let round = 0; round < 100; round += 1) {
        const { text, addresses } = madeUpDraft(random);
        const answered = await changed(text, (sent) => madeUpAnswer(sent, random));
        expect(sorted(linksIn(answered)), text).toEqual(sorted(addresses));
      }
    });

    it("a draft of nothing but the user's links has nothing to change, and nothing is sent", async () => {
      const { drafts } = await draft();
      generate.mockClear();
      await expect(adjust(drafts[0]?.draftId ?? "", "https://example.com")).rejects.toMatchObject({
        error: { code: "policy", reason: "only_links" },
      });
      expect(generate).not.toHaveBeenCalled();
    });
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
