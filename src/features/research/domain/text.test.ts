import { describe, expect, it } from "vitest";
import { findAddresses } from "@/features/drafting/domain/web-addresses";
import { MANY_ROUNDS, linksWithHost, randomFrom } from "../../../../tests/setup/made-up-drafts";
import { cleanLine, cleanQuery, cleanText } from "./text";

describe("model text in research", () => {
  it.each([
    ["See evil.example.com for more.", "See for more."],
    ["The fall was 20 percent (https://evil.invalid/x?y=1).", "The fall was 20 percent."],
    ["[The report](https://evil.invalid) says 20.", "The report says 20."],
    ["Ask me@evil.com, or not.", "Ask, or not."],
  ])("loses every address: %s", (text, expected) => {
    expect(cleanText(text)).toBe(expected);
  });

  it("drops an allowed address if more signs make it lead elsewhere (SR-11)", () => {
    for (const sign of ["'", "(", "(x)", "”", ":p"]) {
      const text = `See https://booking.com${sign}@1249763844 now`;
      expect(cleanText(text, ["https://booking.com"]), text).not.toMatch(/booking|1249763844/);
    }
  });

  it.each([
    "See evil .com and a.com now",
    "https:// :x@1249763844/login and evil.com",
    "See evil(b.com).com now",
    "See evil[b.com].com now",
    "See evil ( b.com ) .com now",
    "See evil。com now",
    "See @b.org.comhttps:x now",
  ])("puts no address together from what is left: %s", (text) => {
    for (const cleaned of [cleanText(text), cleanQuery(text)]) {
      expect(findAddresses(cleaned), cleaned).toEqual([]);
      expect(linksWithHost(cleaned), cleaned).toEqual([]);
    }
  });

  it("puts no address together from made-up parts", MANY_ROUNDS, () => {
    const parts = [
      "evil",
      ".com",
      "a.com",
      "https:",
      "//",
      ":x",
      "@",
      "1249763844",
      "(",
      ")",
      "[",
      "]",
    ];
    const all = [...parts, " ", " ", " ", ".", ",", "me@b.org", "\n", "https://c.com/x"];
    const random = randomFrom(20261229);
    for (let round = 0; round < 5_000; round += 1) {
      const text = Array.from({ length: 10 }, () => all[random.below(all.length)]).join("");
      for (const cleaned of [cleanText(text), cleanQuery(text)]) {
        expect(findAddresses(cleaned), JSON.stringify([text, cleaned])).toEqual([]);
      }
    }
  });

  it("keeps an address that is allowed, and only that one", () => {
    expect(cleanText("booking.com grew. evil.com did not.", ["booking.com"])).toBe(
      "booking.com grew. did not.",
    );
  });

  it("leaves other text as it is", () => {
    expect(cleanText("  Two  spaces (and) a line\nbreak . ")).toBe(
      "Two  spaces (and) a line\nbreak .",
    );
  });

  it("shows everything it holds", () => {
    expect(cleanText("a\u202eb\u200bc")).toBe("abc");
    expect(cleanLine("a\u202e\n\n b\tc ")).toBe("a b c");
  });

  it("reads a long hostile text in linear time", () => {
    const start = performance.now();
    for (const part of ["( ", "[", "evil.com ", " ", "\n("]) cleanText(part.repeat(8_000));
    expect(performance.now() - start).toBeLessThan(2_000);
  });
});
