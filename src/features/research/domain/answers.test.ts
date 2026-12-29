import { describe, expect, it } from "vitest";
import { analysisAnswer, comparisonAnswer } from "./answers";

const claim = (text: string, query = "a query") => ({ text, query });
const answer = (fields: object = {}) => ({
  summary: "One. Two.",
  opinions: ["I like it."],
  claims: [claim("Sales fell by 50 percent.")],
  ...fields,
});
const read = (fields: object = {}, post = "A made-up post.") =>
  analysisAnswer(post).parse(answer(fields));
const refuses = (fields: object) => analysisAnswer("").safeParse(answer(fields)).success;

describe("the answer with summary and claims", () => {
  it("gives summary, opinions and claims", () => {
    expect(read()).toEqual(answer());
  });

  it("keeps at most five claims", () => {
    const claims = Array.from({ length: 8 }, (_, index) => claim(`Claim ${index}`));
    expect(read({ claims }).claims).toEqual(claims.slice(0, 5));
  });

  it("keeps each claim once, and none without words", () => {
    const claims = [claim("One."), claim(" \u200b"), claim("one. "), claim("Two.")];
    expect(read({ claims }).claims.map(({ text }) => text)).toEqual(["One.", "Two."]);
  });

  it("keeps at most twenty opinions, and none without words", () => {
    const opinions = ["", ...Array.from({ length: 30 }, (_, index) => `Opinion ${index}`)];
    expect(read({ opinions }).opinions).toEqual(opinions.slice(1, 21));
  });

  it("without claims is a whole answer", () => {
    expect(read({ claims: [] }).claims).toEqual([]);
  });

  it("a verdict and a source beside a claim are not read (AC-015b)", () => {
    const claims = [{ ...claim("One."), status: "supported", sources: ["https://evil.invalid"] }];
    expect(JSON.stringify(read({ claims }))).not.toMatch(/supported|evil/);
  });

  it("an address that the post does not hold is removed everywhere", () => {
    const evil = "Go to evil.com now";
    const result = read({ summary: evil, opinions: [evil], claims: [claim(evil, evil)] });
    expect(JSON.stringify(result)).not.toContain("evil");
  });

  it("a name with a dot that stands in the post stays", () => {
    const { claims } = read(
      { claims: [claim("Booking.com grew.")] },
      "Did you know? Booking.com grew.",
    );
    expect(claims[0]?.text).toBe("Booking.com grew.");
  });

  it("a query is one line of at most 200 characters", () => {
    const [found] = read({ claims: [claim("One.", `a\nb${"c".repeat(400)}`)] }).claims;
    expect(found?.query).toBe(`a b${"c".repeat(197)}`);
  });

  it("a claim is cut after 500 characters", () => {
    expect(read({ claims: [claim("c".repeat(900))] }).claims[0]?.text).toBe("c".repeat(500));
  });

  it("no mail or web address gets into a query, also not one of the post", () => {
    const post = "Ask anna@firma.example or see https://example.com/anna?id=1 and Booking.com.";
    const text = "Booking.com grew, says anna@firma.example (https://example.com/anna?id=1).";
    const [found] = read({ claims: [claim(text, text)] }, post).claims;

    expect(found?.text).toBe(text);
    expect(found?.query).toBe("Booking com grew, says.");
  });

  it("a claim of which no query is left is not listed", () => {
    const post = "anna@firma.example";
    expect(read({ claims: [claim(post, post)] }, post).claims).toEqual([]);
  });

  it("without a query the claim itself is the query", () => {
    const text = "d".repeat(300);
    expect(read({ claims: [claim(text, " ")] }).claims[0]?.query).toBe("d".repeat(200));
  });

  it.each([
    ["no summary", { summary: "" }],
    ["a summary of hidden characters", { summary: "\u200b" }],
    ["too long a summary", { summary: "s".repeat(2_001) }],
    ["text far beyond any answer", { summary: "\u200b".repeat(30_000) }],
    ["no list of claims", { claims: null }],
  ])("with %s is refused", (_name, fields) => {
    expect(refuses(fields)).toBe(false);
  });
});

describe("the answer of a comparison", () => {
  const compared = { status: "supported", reason: "It says so.", source_ids: ["s1"] };

  it("gives status, reason and IDs", () => {
    expect(comparisonAnswer([]).parse(compared)).toEqual({
      status: "supported",
      reason: "It says so.",
      sourceIds: ["s1"],
    });
  });

  it("an address in the reason is removed, unless it is one of the names that are shown", () => {
    const reason = "reuters.com says 20, see evil.com/x.";
    expect(comparisonAnswer(["reuters.com"]).parse({ ...compared, reason }).reason).toBe(
      "reuters.com says 20, see.",
    );
  });

  it.each([
    { status: "true" },
    { reason: "r".repeat(2_001) },
    { source_ids: "s1" },
    { reason: null },
  ])("%j is refused", (fields) => {
    expect(comparisonAnswer([]).safeParse({ ...compared, ...fields }).success).toBe(false);
  });
});
