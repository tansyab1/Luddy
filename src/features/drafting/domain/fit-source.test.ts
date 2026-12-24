import { describe, expect, it } from "vitest";
import type { PostContext, VoiceProfile } from "@/shared/messaging/contracts";
import { draftBudget } from "./draft-budget";
import { fitSource } from "./fit-source";
import { adjustRequest, draftRequest } from "./prompt";

const source = (change: Partial<PostContext> = {}): PostContext => ({
  origin: "pasted",
  text: "A made-up post.",
  target: null,
  comments: [],
  isShortened: false,
  hasMedia: false,
  ...change,
});
const comment = (length: number) => ({ role: "Commenter", text: "c".repeat(length) });
const CLOUD = draftBudget(null);
const bytesOf = (text: string) => new TextEncoder().encode(text).length;

describe("fitSource", () => {
  it("changes nothing that fits", () => {
    const whole = source({ target: comment(100), comments: [comment(1_500), comment(3)] });
    expect(fitSource({ source: whole, budget: CLOUD })).toEqual({
      status: "fits",
      source: whole,
      isPartial: false,
      samplesLeftOut: 0,
    });
  });

  it("cuts the end of a long post, and the model learns that it is incomplete", () => {
    const fit = fitSource({ source: source({ text: "p".repeat(12_001) }), budget: CLOUD });
    expect(fit).toMatchObject({ status: "fits", isPartial: true });
    if (fit.status !== "fits") return;
    expect(fit.source.text).toBe("p".repeat(12_000));
    expect(fit.source.isShortened).toBe(true);
  });

  it("never cuts the comment that is answered", () => {
    const target = { role: null, text: "t".repeat(11_900) };
    const fit = fitSource({
      source: source({ target, text: "p".repeat(500), comments: [comment(200)] }),
      budget: CLOUD,
    });
    if (fit.status !== "fits") throw new Error("it must fit");
    expect(fit.source.target).toEqual(target);
    expect(fit.source.text).toHaveLength(100);
    expect(fit.source.comments).toEqual([]);
    expect(fitSource({ source: source({ target: comment(12_001) }), budget: CLOUD }).status).toBe(
      "too-long",
    );
  });

  it("leaves out writing samples first, and that alone is not a partial text", () => {
    const budget = { maxChars: 12_000, maxBytes: 1_100 };
    const fit = fitSource({
      source: source({ text: "p".repeat(500) }),
      samples: ["a".repeat(500), "b".repeat(500)],
      budget,
    });
    expect(fit).toMatchObject({ status: "fits", isPartial: false, samplesLeftOut: 1 });
  });

  it("counts a draft that is adjusted, and never cuts it", () => {
    const budget = { maxChars: 12_000, maxBytes: 1_000 };
    const long = source({ text: "p".repeat(900) });
    expect(fitSource({ source: long, budget })).toMatchObject({ isPartial: false });
    expect(fitSource({ source: long, budget, draft: "d".repeat(500) })).toMatchObject({
      isPartial: true,
    });
    expect(fitSource({ source: long, budget, draft: "d".repeat(1_000) }).status).toBe("too-long");
  });
});

describe("the budget of a model on this device", () => {
  const LONG = source({
    text: 'Ein längerer Text — mit 引用 und "Zeichen".\n'.repeat(900),
    target: comment(1_000),
    comments: Array.from({ length: 20 }, () => comment(700)),
  });
  const TOKENS = 8_192;
  const fitted = (draft?: string) => {
    const fit = fitSource({
      source: LONG,
      budget: draftBudget(TOKENS),
      ...(draft !== undefined && { draft }),
    });
    if (fit.status !== "fits") throw new Error("it must fit");
    return fit.source;
  };
  const sizeOf = ({ instructions, input, answer }: ReturnType<typeof draftRequest>) =>
    bytesOf(instructions) + bytesOf(input) + bytesOf(JSON.stringify(answer.schema));

  it("holds each whole request, with room for the answer", () => {
    const room = (TOKENS - 2_048) * 3;
    for (const task of ["comment", "reply"] as const) {
      expect(sizeOf(draftRequest({ task, source: fitted(), voice: null }))).toBeLessThanOrEqual(
        room,
      );
    }
    const text = "d".repeat(1_250);
    for (const change of [{ kind: "shorten" }, { kind: "tone", tone: "more-formal" }] as const) {
      const request = adjustRequest({ source: fitted(text), voice: null, text, change });
      expect(sizeOf(request)).toBeLessThanOrEqual(room);
    }
  });

  it("counts the voice too, whatever is in it (AC-031b)", () => {
    const voice: VoiceProfile = {
      ...{ tone: "conversational", expertise: "ü".repeat(500), language: "zh-Hant" },
      avoidPhrases: Array.from({ length: 20 }, () => '"é'.repeat(40)),
      samples: ["a", "b", "c"].map((one) => one.repeat(1_000)),
    };
    const { samples } = voice;
    const fit = fitSource({ source: LONG, budget: draftBudget(TOKENS, voice), samples });
    if (fit.status !== "fits") throw new Error("it must fit");
    expect(fit.samplesLeftOut).toBe(3);
    const request = draftRequest({
      ...{ task: "reply", source: fit.source },
      voice: { ...voice, samples: [] },
    });
    expect(sizeOf(request)).toBeLessThanOrEqual((TOKENS - 2_048) * 3);

    const short = fitSource({ source: source(), budget: draftBudget(TOKENS, voice), samples });
    expect(short).toMatchObject({ samplesLeftOut: 0 });
    const whole = draftRequest({ task: "comment", source: source(), voice });
    expect(sizeOf(whole)).toBeLessThanOrEqual((TOKENS - 2_048) * 3);
  });

  it("is smaller for a model with a smaller context, and never below nothing", () => {
    expect(draftBudget(4_096).maxBytes).toBeLessThan(draftBudget(8_192).maxBytes ?? 0);
    expect(draftBudget(512).maxBytes).toBe(0);
    expect(CLOUD.maxBytes).toBeNull();
  });
});
