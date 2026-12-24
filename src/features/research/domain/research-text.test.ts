import { describe, expect, it } from "vitest";
import type { PostContext } from "@/shared/messaging/contracts";
import { fitResearchText, fitResearchWithin } from "./research-text";

const post: PostContext = {
  origin: "page",
  text: "The post.",
  target: { role: "Commenter 1", text: "The comment." },
  comments: [{ role: "Commenter 2", text: "Another comment." }],
  isShortened: false,
  hasMedia: false,
};

describe("the text that is researched", () => {
  it("is the post alone: comments of other people are not needed", () => {
    expect(fitResearchText(post, null)).toEqual({
      source: { ...post, target: null, comments: [] },
      isPartial: false,
    });
  });

  it("is the comment if the post is not visible", () => {
    expect(fitResearchText({ ...post, text: "" }, null)?.source.text).toBe("The comment.");
  });

  it("is cut to the limit, and says so", () => {
    const fit = fitResearchText({ ...post, text: "x".repeat(12_001) }, null);
    expect(fit).toMatchObject({ isPartial: true, source: { isShortened: true } });
    expect(fit?.source.text).toHaveLength(12_000);
  });

  it.each([
    ["there is no text", { ...post, text: "", target: null }, null],
    ["the model has no room", post, 100],
  ])("is nothing if %s", (_name, source, contextTokens) => {
    expect(fitResearchText(source, contextTokens)).toBeNull();
  });
});

describe("fitResearchWithin", () => {
  it("says for the budget that a screen knows what the worker will say", () => {
    const long = { ...post, text: "word ".repeat(4_000) };
    const budget = { maxChars: 100, maxBytes: null };

    expect(fitResearchWithin(post, budget)).toEqual({
      source: fitResearchText(post, null)?.source,
      isPartial: false,
    });
    expect(fitResearchWithin(long, budget)?.isPartial).toBe(true);
    expect(fitResearchWithin({ ...post, text: "", target: null }, budget)).toBeNull();
  });
});
