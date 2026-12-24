import { describe, expect, it } from "vitest";
import { findGaps } from "@/shared/lib/gaps";
import { visibleText } from "@/shared/lib/visible-text";
import { addressesIn, cleanDraft, withoutHidden } from "./text";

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
    ["Sinhala with a joiner", "\u0dc1\u0dca\u200d\u0dbb\u0dd3"],
    ["Bengali with a joiner", "\u09b0\u200d\u09cd\u09af"],
    ["a Han character in one of its forms", "\u845b\u{e0100}\u57ce"],
    ["Mongolian with its shapes", "\u1820\u180b\u1828\u180e\u1820"],
    ["the flag of Scotland", "\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}"],
  ])("%s stays as it is", (_name, text) => {
    expect(withoutHidden(text)).toBe(text);
  });
});

it("has the same rule for the text on the screen, in the store and in a request (review L3)", () => {
  const signs = ["\u200d", "\u200c", "\ufe0f", "\u{e0100}", "\u180b", "\u00ad", "\u{e0041}"];
  const letters = [
    "a",
    "1",
    "\u0dca",
    "\u09b0",
    "\u0645",
    "\u845b",
    "\u1820",
    "\u2764",
    "\u{1f468}",
    " ",
  ];
  for (const before of letters)
    for (const sign of signs)
      for (const after of letters) {
        const text = `${before}${sign}${after}`;
        expect(withoutHidden(text), JSON.stringify(text)).toBe(visibleText(text));
      }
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
    ["看 葛\u{e0100}城.com 吧", `看 ${LINK_GAP} 吧`],
    ["Mail x@葛\u{e0100}.com", `Mail ${LINK_GAP}`],
    ["one https://a.example two https://b.example", `one ${LINK_GAP} two ${LINK_GAP}`],
    // Capital letters, and endings beyond the well-known ones.
    ["Read evil.Com today", `Read ${LINK_GAP} today`],
    ["Read eViL.cOm today", `Read ${LINK_GAP} today`],
    ["Read evil.top today", `Read ${LINK_GAP} today`],
    ["Read bit.ly today", `Read ${LINK_GAP} today`],
    ["Read evil.zip.", `Read ${LINK_GAP}.`],
    ["Read //evil.sh today", `Read ${LINK_GAP} today`],
    ["Read www.evil.unknown today", `Read ${LINK_GAP} today`],
    // Mail.
    ["Mail bob@corp.top today", `Mail ${LINK_GAP} today`],
    ["Mail bob.me+x@corp.top today", `Mail ${LINK_GAP} today`],
    ["Mail mailto:bob@evil.zip today", `Mail ${LINK_GAP} today`],
    // Other dots.
    ["看 evil。com/x 吧", `看 ${LINK_GAP} 吧`],
    ["Read evil。com today", `Read ${LINK_GAP} today`],
    ["Read evil｡com today", `Read ${LINK_GAP} today`],
    ["Read evil．com today", `Read ${LINK_GAP} today`],
    ["Read evil․com today", `Read ${LINK_GAP} today`],
    ["Read evil[.]com today", `Read ${LINK_GAP} today`],
    ["Read evil(.)com today", `Read ${LINK_GAP} today`],
    ["Read evil[dot]com today", `Read ${LINK_GAP} today`],
    // Other letters, which browsers turn into the same address.
    ["Read ｅｖｉｌ．ｃｏｍ today", `Read ${LINK_GAP} today`],
    ["Read 𝐞𝐯𝐢𝐥.𝐜𝐨𝐦 today", `Read ${LINK_GAP} today`],
    ["Read ⓔⓥⓘⓛ.ⓒⓞⓜ today", `Read ${LINK_GAP} today`],
    ["Это пример.рф/a вот", `Это ${LINK_GAP} вот`],
    ["Это ПРИМЕР.РФ вот", `Это ${LINK_GAP} вот`],
    ["Read münchen.de today", `Read ${LINK_GAP} today`],
    ["Read xn--e1afmkfd.xn--p1ai today", `Read ${LINK_GAP} today`],
    ["Read 😀.ws today", `Read ${LINK_GAP} today`],
    ["请看例子.com的文章", `${LINK_GAP}的文章`],
    ["例子.中国的文章", `${LINK_GAP}的文章`],
    ["ดูevil.comนะ", `ดู${LINK_GAP}นะ`],
    // Hidden characters that stay because writing needs them elsewhere.
    ["Read evil1\ufe0f.com today", `Read ${LINK_GAP} today`],
    ["Read ev\u200bil.c\u2060om today", `Read ${LINK_GAP} today`],
    // Other schemes and forms.
    ["Use javascript:alert(1) now", `Use ${LINK_GAP}(1) now`],
    ["Use data:text/html,x now", `Use ${LINK_GAP} now`],
    ["Use https:\\\\evil now", `Use ${LINK_GAP} now`],
    ["Use https:/evil now", `Use ${LINK_GAP} now`],
    ["Use hxxps://evil now", `Use ${LINK_GAP} now`],
    ["Use http://[::1]/x now", `Use ${LINK_GAP} now`],
    ["Use http://3232235777 now", `Use ${LINK_GAP} now`],
    ["Use 192.168.0.1:8080/x now", `Use ${LINK_GAP} now`],
    ["Use 192.168.0.1 now", `Use ${LINK_GAP} now`],
    ["Use evil.com:8080 now", `Use ${LINK_GAP} now`],
    ["Read [this](evil.top/x) today", `Read this ${LINK_GAP} today`],
    ["Read [evil.top](https://b.example) today", `Read ${LINK_GAP} ${LINK_GAP} today`],
    // Text around it must not hide it.
    ["wait...evil.top", `wait...${LINK_GAP}`],
    ["a-.evil.top", LINK_GAP],
    ["a.b.c.d.e.f.g.h.i.j.k.evil.top", LINK_GAP],
    ["ASP.NET.evil.com", LINK_GAP],
    ["ASP.NET/evil", LINK_GAP],
    ["mail bob@ASP.NET", `mail ${LINK_GAP}`],
    ["evil.com.It works", `${LINK_GAP}.It works`],
    ["evil.in/x", LINK_GAP],
    ["Read evil.com, now", `Read ${LINK_GAP}, now`],
    ['"evil.top/x" says', `"${LINK_GAP}" says`],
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
    "We use ASP.NET and Socket.IO daily",
    "Is it Node.js? Yes, Node.js/React.",
    "At 9 a.m. in the U.S. it was 3.5/5.",
    "He left.So did I.At last.",
    "我们用了三年。AI 很重要。",
    "我们用OpenAI。AI 很重要。",
    "他走了。公司没有变。",
    "第一句。第二句。",
    "Он ушёл.Потом вернулся.",
    "Well...so what",
    "Call 300.1.2.3 or 1.2.3.4.5",
    "@name and #tag and a: b",
    "Type http:// before it",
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
