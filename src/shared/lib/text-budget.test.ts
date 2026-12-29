import { describe, expect, it } from "vitest";
import { SENT_TEXT_MAX_CHARS } from "@/shared/config/limits";
import { fitText, type SourceText, textBudget } from "./text-budget";

const CLOUD = textBudget(null);
const local = (contextTokens: number, ...fixedParts: string[]) =>
  textBudget({ contextTokens, fixedParts });
/** A budget of exactly this many bytes for the text of one post. The two quotes count too. */
const bytes = (maxBytes: number) => ({ maxChars: SENT_TEXT_MAX_CHARS, maxBytes: maxBytes + 2 });

const source = (change: Partial<SourceText> = {}): SourceText => ({
  post: "The post.",
  target: null,
  comments: [],
  samples: [],
  draft: null,
  ...change,
});
const fitted = (change: Partial<SourceText>, budget = CLOUD) => {
  const result = fitText(source(change), budget);
  if (result.status !== "fits") throw new Error("expected it to fit");
  return result;
};
const NOTHING = { isPostShortened: false, comments: 0, shortenedComments: 0, samples: 0 };

describe("textBudget", () => {
  it("for a cloud model counts characters only", () => {
    expect(CLOUD).toEqual({ maxChars: 12_000, maxBytes: null });
  });

  it("for a model on this computer leaves room for the answer and the fixed parts", () => {
    // 8,192 - 2,048 tokens, with three bytes for a token.
    expect(local(8192)).toEqual({ maxChars: 12_000, maxBytes: 18_432 });
    expect(local(8192, "abc", "é语").maxBytes).toBe(18_432 - 3 - 5);
  });

  it("is never below zero", () => {
    expect(local(1024).maxBytes).toBe(0);
    expect(local(2050, "x".repeat(100)).maxBytes).toBe(0);
  });
});

describe("what fits", () => {
  it("is sent as it is", () => {
    const all = {
      post: "The post.",
      target: "The target.",
      comments: ["One.", "Two."],
      samples: ["A sample."],
      draft: "A draft.",
    };

    expect(fitted(all, local(8192))).toEqual({
      status: "fits",
      text: all,
      leftOut: NOTHING,
      isPartial: false,
    });
  });

  it("can be a reply without a visible post", () => {
    expect(fitted({ post: "", target: "The target." }).text.post).toBe("");
  });

  it("does not change what it was given", () => {
    const given = Object.freeze(
      source({ post: "x".repeat(20_000), comments: Object.freeze(["One."]) }),
    );

    expect(() => fitText(given, CLOUD)).not.toThrow();
  });
});

describe("the character limits", () => {
  it.each([
    [12_000, 12_000, false],
    [12_001, 12_000, true],
    [50_000, 12_000, true],
  ])("a post of %i characters", (length, kept, isPartial) => {
    const result = fitted({ post: "x".repeat(length) });

    expect(result.text.post).toHaveLength(kept);
    expect(result).toMatchObject({ isPartial, leftOut: { isPostShortened: isPartial } });
  });

  it("the target comment stays whole, and the post makes room for it", () => {
    const { text } = fitted({ post: "p".repeat(12_000), target: "t".repeat(2_000) });

    expect(text.target).toHaveLength(2_000);
    expect(text.post).toHaveLength(10_000);
  });

  it("a longer post leaves out comments, the furthest first", () => {
    const comments = ["a", "b", "c"].map((letter) => letter.repeat(1_000));
    const { text, leftOut, isPartial } = fitted({ post: "p".repeat(9_500), comments });

    expect(text.post).toHaveLength(9_500);
    expect(text.comments).toEqual(comments.slice(0, 2));
    expect({ leftOut, isPartial }).toEqual({
      leftOut: { ...NOTHING, comments: 1 },
      isPartial: true,
    });
  });

  it("a comment after one that does not fit is not put in its place", () => {
    const comments = ["a".repeat(1_000), "b"];

    expect(fitted({ post: "p".repeat(11_500), comments }).text.comments).toEqual([]);
  });

  it("one comment has at most 1,500 characters", () => {
    const { text, leftOut, isPartial } = fitted({ comments: ["a".repeat(1_501), "b"] });

    expect(text.comments.map(({ length }) => length)).toEqual([1_500, 1]);
    expect({ leftOut, isPartial }).toEqual({
      leftOut: { ...NOTHING, shortenedComments: 1 },
      isPartial: true,
    });
  });

  it("there are at most 20 comments", () => {
    const { text, leftOut } = fitted({ comments: Array.from({ length: 23 }, () => "a") });

    expect(text.comments).toHaveLength(20);
    expect(leftOut.comments).toBe(3);
  });

  it("samples and the draft are Luddy's own data and do not count as text of the post", () => {
    const samples = ["s".repeat(2_000)];
    const result = fitted({ post: "p".repeat(12_000), samples, draft: "d".repeat(1_250) });

    expect(result).toMatchObject({ isPartial: false, text: { samples } });
  });
});

describe("the budget of a model on this computer", () => {
  const all = {
    post: "p".repeat(1_000),
    target: "t".repeat(100),
    comments: ["a".repeat(1_000), "b".repeat(1_000)],
    samples: ["s".repeat(1_000), "z".repeat(1_000)],
    draft: "d".repeat(100),
  };
  const within = (maxBytes: number) => fitted(all, { maxChars: 12_000, maxBytes });

  it.each([
    [5_300, { ...NOTHING }, false],
    [4_300, { ...NOTHING, samples: 1 }, false],
    [3_300, { ...NOTHING, samples: 2 }, false],
    [2_300, { ...NOTHING, samples: 2, comments: 1 }, true],
    [1_300, { ...NOTHING, samples: 2, comments: 2 }, true],
    [800, { isPostShortened: true, shortenedComments: 0, samples: 2, comments: 2 }, true],
  ])("with %i bytes leaves out, in this order", (maxBytes, leftOut, isPartial) => {
    // Each text costs its two quotes too, 14 bytes at most.
    const result = within(maxBytes + 14);

    expect({ leftOut: result.leftOut, isPartial: result.isPartial }).toEqual({
      leftOut,
      isPartial,
    });
    expect(result.text).toMatchObject({ target: all.target, draft: all.draft });
    expect(all.post.startsWith(result.text.post)).toBe(true);
  });

  it("the first sample and the nearest comment stay longest", () => {
    expect(within(4_314).text.samples).toEqual([all.samples[0]]);
    expect(within(2_314).text.comments).toEqual([all.comments[0]]);
  });

  it("counts bytes, so a Chinese text fills the budget sooner than an English one", () => {
    const budget = local(8192, "i".repeat(3_000));

    expect(fitted({ post: "x".repeat(12_000) }, budget).isPartial).toBe(false);
    const { text, isPartial } = fitted({ post: "语".repeat(12_000) }, budget);
    expect(isPartial).toBe(true);
    // Architecture §7.4 names about 5,000 characters.
    expect(text.post.length).toBeGreaterThan(5_000);
    expect(text.post.length).toBeLessThan(5_200);
  });

  it("counts a text as it is sent, where quotes and line breaks take more room", () => {
    expect(fitted({ post: '"\n"\n' }, bytes(6)).text.post).toBe('"\n"');
  });
});

describe("too long", () => {
  it.each([
    ["the target alone is above the character limit", { target: "t".repeat(12_001) }, CLOUD],
    ["the target leaves no room for the post", { target: "t".repeat(12_000) }, CLOUD],
    ["target and draft do not fit", { target: "tt", draft: "dd" }, bytes(3)],
    ["nothing of the post is left", { post: "语语" }, bytes(2)],
    ["the fixed parts fill everything", {}, local(2_049, "xxx")],
  ])("if %s", (_name, change, budget) => {
    expect(fitText(source(change), budget)).toEqual({ status: "too-long" });
  });

  it("nothing is ever sent above the budget", () => {
    for (let maxBytes = 0; maxBytes < 120; maxBytes++) {
      const given = source({ target: "目标", comments: ["é one", "two"], samples: ['s"s'] });
      const result = fitText(given, { maxChars: 12_000, maxBytes });
      if (result.status !== "fits") continue;
      const { post, target, comments, samples } = result.text;
      const size = [post, target, ...comments, ...samples]
        .map((text) => new TextEncoder().encode(JSON.stringify(text)).length)
        .reduce((sum, one) => sum + one, 0);
      expect(size).toBeLessThanOrEqual(maxBytes);
    }
  });
});

describe("the place of a cut", () => {
  const FAMILY = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
  const FLAG = "\u{1F1F8}\u{1F1E6}";
  const THUMB = "\u{1F44D}\u{1F3FD}";
  const HEART = "\u2764\uFE0F";
  const ACCENT = "e\u0301";
  const ARABIC = "\u0628\u064E";

  it.each([
    ["an emoji of two code units", "\u{1F600}"],
    ["a family joined from three", FAMILY],
    ["a flag", FLAG],
    ["a skin tone", THUMB],
    ["a variation selector", HEART],
    ["a combining accent", ACCENT],
    ["an Arabic letter with its vowel", ARABIC],
  ])("is never inside %s", (_name, sign) => {
    const post = `${"x".repeat(11_990)}${sign.repeat(20)}`;
    const { text } = fitted({ post });
    const rest = text.post.slice(11_990);

    expect(text.post.length).toBeLessThanOrEqual(12_000);
    expect(text.post.length).toBeGreaterThan(12_000 - sign.length);
    expect(rest).toBe(sign.repeat(rest.length / sign.length));
    const comment = fitted({ comments: [`${"x".repeat(1_499)}${sign}`] }).text.comments[0];
    expect(comment).toBe("x".repeat(1_499));
  });

  it.each([
    ["English", "Small teams ship more often. "],
    ["Arabic", "الفرق الصغيرة تنشر أكثر. "],
    ["Chinese", "小团队发布得更频繁。"],
    ["emoji", `${FAMILY}${FLAG}${THUMB}`],
  ])("is right for every budget in bytes: %s", (_name, words) => {
    const post = words.repeat(4);
    const signs = Array.from(
      new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(post),
      ({ segment }) => segment,
    );
    const starts = new Set(signs.map((_, index) => signs.slice(0, index).join("")));

    for (let size = 40; size < new TextEncoder().encode(post).length; size += 1) {
      const { text } = fitted({ post }, bytes(size));
      expect(starts).toContain(text.post);
      expect(text.post.isWellFormed()).toBe(true);
    }
  });
});
