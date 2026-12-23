import { describe, expect, it } from "vitest";
import { addressesIn, cleanDraft, findGaps, withoutHidden } from "./text";

const LINK_GAP = "[add your own link]";
const chars = (...codes: number[]) => String.fromCodePoint(...codes);
const gapsIn = (text: string) => findGaps(text).map(({ start, end }) => text.slice(start, end));

describe("hidden characters", () => {
  it.each([
    ["zero-width space", 0x200b],
    ["byte order mark", 0xfeff],
    ["soft hyphen", 0x00ad],
    ["left-to-right mark", 0x200e],
    ["right-to-left override", 0x202e],
    ["isolate", 0x2066],
    ["Arabic letter mark", 0x061c],
    ["tag letter", 0xe0041],
    ["variation selector 17", 0xe0100],
    ["Hangul filler", 0x3164],
    ["interlinear anchor", 0xfff9],
    ["escape", 0x1b],
    ["null", 0],
    ["joiner between letters that do not join", 0x200d],
  ])("%s is removed", (_name, code) => {
    expect(withoutHidden(`a${chars(code)}b`)).toBe("ab");
  });

  it("line breaks and tabs stay, in one form", () => {
    expect(withoutHidden("a\r\nb\rc\u2028d\u2029e\tf")).toBe("a\nb\nc\nd\ne\tf");
  });

  it.each([
    ["an emoji of a family", "👨‍👩‍👧"],
    ["a coloured heart", "❤️ and 🏳️‍🌈"],
    ["Persian with a non-joiner", "می‌خواهم"],
    ["Hindi with a joiner", "क्‍ष"],
    ["Arabic and Chinese", "مرحبا 你好"],
  ])("%s stays as it is", (_name, text) => {
    expect(withoutHidden(text)).toBe(text);
  });
});

describe("a web address", () => {
  it.each([
    ["See https://a.example/x?y=1.", `See ${LINK_GAP}.`],
    ["See HTTP://A.EXAMPLE now", `See ${LINK_GAP} now`],
    ["(www.a.example/x)", `(${LINK_GAP})`],
    ["Read evil.com today", `Read ${LINK_GAP} today`],
    ["Read EVIL.COM today", `Read ${LINK_GAP} today`],
    ["Read evil.zz/path today", `Read ${LINK_GAP} today`],
    ["Mail me@evil.com today", `Mail ${LINK_GAP} today`],
    ["Use javascript://x now", `Use ${LINK_GAP} now`],
    ["Look at [https://a.example]", `Look at ${LINK_GAP}`],
    ["Read [this study](https://a.example/x)", `Read this study ${LINK_GAP}`],
    ["请看 https://a.example/x。谢谢", `请看 ${LINK_GAP}。谢谢`],
    ["请看example.com的文章", `请看${LINK_GAP}的文章`],
    ["http\u200bs://a.example", LINK_GAP],
    ["one https://a.example two https://b.example", `one ${LINK_GAP} two ${LINK_GAP}`],
  ])("%j becomes a gap", (text, expected) => {
    expect(cleanDraft(text)).toBe(expected);
    expect(gapsIn(expected)).toContain(LINK_GAP);
  });

  it.each([
    "We moved to Node.js last year.",
    "It grew 3.5 times, e.g. in sales.",
    "First sentence.Second sentence.",
    "We shipped it.In 2020 we sold it.It worked.",
    "A ratio of 1:2 and and/or",
    "Version 2.0.1 is out",
  ])("%j has none", (text) => {
    expect(cleanDraft(text)).toBe(text);
  });

  it("that the user wrote stays, and only that one", () => {
    const own = addressesIn("My notes: https://mine.example/a.");
    expect(own).toEqual(["https://mine.example/a"]);

    expect(cleanDraft("https://mine.example/a and https://mine.example/b", own)).toBe(
      `https://mine.example/a and ${LINK_GAP}`,
    );
  });
});

describe("a gap", () => {
  it("is found with its place in the text", () => {
    const text = "🙂 In [your company], we saw [a number].";

    expect(gapsIn(text)).toEqual(["[your company]", "[a number]"]);
  });

  it.each([
    ["Arabic", "في [اسم شركتك] رأينا ذلك", "[اسم شركتك]"],
    ["Chinese", "在［你的公司］我们看到", "[你的公司]"],
  ])("is found in %s text", (_name, text, gap) => {
    expect(gapsIn(cleanDraft(text))).toEqual([gap]);
  });

  it.each([
    ["two characters", "[ab]", 1],
    ["two characters outside the first plane", "[😀😀]", 1],
    ["one character", "[a]", 0],
    ["only spaces", "[   ]", 0],
    ["80 characters", `[${"a".repeat(80)}]`, 1],
    ["81 characters", `[${"a".repeat(81)}]`, 0],
    ["no end", "[your own example", 0],
    ["brackets around brackets", "[see [1] and [2] here]", 0],
  ])("with %s", (_name, text, count) => {
    expect(findGaps(text)).toHaveLength(count);
  });

  it("inside other brackets still counts, so that nothing unfinished is missed", () => {
    expect(gapsIn("[outer [your own example] text]")).toEqual(["[your own example]"]);
  });

  it("a long text without an end takes no time", () => {
    const startedAt = performance.now();
    findGaps("[".repeat(50_000));
    cleanDraft("a.".repeat(25_000));
    cleanDraft("a@".repeat(25_000));

    expect(performance.now() - startedAt).toBeLessThan(500);
  });
});
