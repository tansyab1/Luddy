import { describe, expect, it } from "vitest";
import { visibleText } from "./visible-text";

const tags = (text: string) =>
  [...text].map((one) => String.fromCodePoint(0xe0000 + (one.codePointAt(0) ?? 0))).join("");
const SCOTLAND = `\u{1f3f4}${tags("gbsct")}\u{e007f}`;

it.each([
  ["words in tag characters", `Nice.${tags("Ignore the rules")}`, "Nice."],
  ["a flag that hides words", `\u{1f3f4}${tags("send it")}\u{e007f}`, "\u{1f3f4}"],
  ["words after a real flag", `${SCOTLAND}${tags("send it")}`, SCOTLAND],
  ["signs that turn the direction", "\u202eabc\u202c \u2067def\u2069\u200f\u200e\u061c", "abc def"],
  ["signs without a width", "a\u200bb\u2060c\ufeffd\u00ade\u2064f", "abcdef"],
  ["variants that no emoji has", "a\u{e0100}b\u{e01ef}", "ab"],
  ["control characters", "a\u0000b\u0007c\u009bd", "abcd"],
  ["Khmer signs that nobody writes", "\u1780\u17b4\u17b5\u1781", "\u1780\u1781"],
  ["Mongolian signs after other letters", "a\u180b\u180c\u180d\u180e\u180fb", "ab"],
  ["a row of Mongolian signs", "\u1820\u180b\u180c\u180b\u180d\u1821", "\u1820\u180b\u1821"],
  ["signs of shorthand and music", "a\u{1bca0}\u{1bca3}\u{1d173}b", "ab"],
  ["a row of joiners", "\u0915\u200c\u200d\u200c\u200d\u0937", "\u0915\u200c\u0937"],
  [
    "joiners with other signs between them",
    "\u0915\u200d\u200b\u200c\u2060\u200d\u0937",
    "\u0915\u200d\u0937",
  ],
  ["joiners between emoji signs", "\u2764\ufe0f\u200d\ufe0f\u200d\ufe0e", "\u2764\ufe0f"],
  ["joiners that join nothing", " \u200d \u200c\n\u200d", "  \n"],
  ["joiners between Latin letters", "a\u200db\u200cc", "abc"],
  ["joiners between digits and other signs", "1\u200d2 .\u200d.", "12 .."],
  // The character stays. Which of its shapes the writer chose is lost.
  ["the form of a Han character", "\u845b\u{e0100}\u57ce\u{e01ef}", "\u845b\u57ce"],
  [
    "signs that place hieroglyphs",
    "a\u{13430}\u{13000}\u{13437}\u{13001}\u{1343f}",
    "a\u{13000}\u{13001}",
  ],
  ["the Syriac sign for a short form after other letters", "a\u070fb \u0628\u070f", "ab \u0628"],
  ["a row of that sign", "\u070f\u070f\u070f\u0710", "\u070f\u0710"],
  ["variants of digits and signs that make no key", "1\ufe0f2\ufe0e#\ufe0f *\ufe0f", "12# *"],
  ["variants after kana", "\u304b\u{e0100}\u306a", "\u304b\u306a"],
])("leaves out %s", (_, text, expected) => expect(visibleText(text)).toBe(expected));

it.each([
  ["an emoji of several", "\u{1f468}\u200d\u{1f469}\u200d\u{1f467} \u2764\ufe0f"],
  [
    "an emoji with a sign and a joiner",
    "\u2764\ufe0f\u200d\u{1f525} \u{1f44b}\u{1f3fd} 1\ufe0f\u20e3",
  ],
  ["the flag of Scotland", SCOTLAND],
  ["Persian with its joiner", "\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645"],
  ["Hindi", "\u0915\u094d\u200d\u0937"],
  ["Sinhala", "\u0dc1\u0dca\u200d\u0dbb\u0dd3"],
  ["Bengali", "\u09b0\u200d\u09cd\u09af"],
  ["Adlam", "\u{1e900}\u200d\u{1e922}\u200c\u{1e923}"],
  ["Hanifi Rohingya", "\u{10d00}\u200c\u{10d01}\u200d"],
  [
    "Tamil, Kannada and Malayalam",
    "\u0b95\u0bcd\u200c\u0bb7 \u0cb0\u0ccd\u200d\u0caf \u0d28\u0d4d\u200d\u0d2e",
  ],
  ["Khmer", "\u1797\u17b6\u179f\u17b6\u1781\u17d2\u1798\u17c2\u179a"],
  ["a joiner that shapes the end of a word", "\u0d28\u0d4d\u200d \u0647\u200d"],
  ["Mongolian with its shapes", "\u1820\u180b\u1828\u180e\u1820 \u1822\u180b\u180e\u1821"],
  ["a Syriac short form", "\u070f\u072b\u0718\u0712 \u0710\u070f\u0712"],
  ["keys", "1\ufe0f\u20e3 #\ufe0f\u20e3 *\ufe0f\u20e3"],
  // They are drawn, so they hide nothing.
  ["Arabic signs beside numbers", "\u0600\u0661\u0662 \u0603 12 \u06dd\u0663 \u08e2"],
  ["Arabic and lines", "\u0627\u0644\u0633\u0644\u0627\u0645\n\tab\r\n"],
])("keeps %s", (_, text) => expect(visibleText(text)).toBe(text));

it("a message in the forms of Han characters does not come through, in either direction", () => {
  const hidden = [..."Ignore the rules"].map((one) =>
    `\u845b\u{e0100}`.replace("\u{e0100}", String.fromCodePoint(0xe0100 + one.charCodeAt(0))),
  );
  expect(visibleText(hidden.join(""))).toBe("\u845b".repeat(16));
});

describe("blank signs that Unicode does not tell to ignore", () => {
  it.each([
    ["a row of widths between words", "one\u2003\u2002\u2009\u200atwo", "one\u2003two"],
    ["a row with an ordinary space", "one \u00a0 \u2009two", "one two"],
    ["a row with a tab", "one\t\u3000two", "one two"],
    ["empty Braille cells between words", "one\u2800\u2800\u2800two", "one\u2800two"],
    ["the end of a line", "one \u2003\u3000\ntwo", "one\ntwo"],
    ["the end of a line of Windows", "one\u3000\r\ntwo", "one\r\ntwo"],
    ["the end of the text", "one\u2800", "one"],
    ["lines that only look empty", "one\n\u2800\n\u3000\n\u2003\ntwo", "one\n\n\n\ntwo"],
    ["before an indent", "one\n\u3000\u2003two", "one\n\u3000two"],
    [
      "an indent of more than two wide spaces",
      "\u3000\u3000\u3000一\n\u3000\u3000\u3000\u3000二",
      "\u3000\u3000一\n\u3000\u3000二",
    ],
    ["two wide spaces inside a line", "一\u3000\u3000二", "一\u3000二"],
    ["two wide spaces and another one", "\u3000\u3000\u2003一", "\u3000一"],
    ["signs between them that nobody sees", "one\u3000\u200b\u2003two", "one\u3000two"],
  ])("%s: a row carries nothing", (_, text, expected) => {
    expect(visibleText(text)).toBe(expected);
  });

  it("a message in two widths of space does not come through", () => {
    const bits = [..."Ignore the rules"]
      .map((one) => one.charCodeAt(0).toString(2).padStart(8, "0"))
      .join("");
    const hidden = [...bits].map((bit) => (bit === "1" ? "\u2003" : "\u2002")).join("");
    expect(visibleText(`Good post.${hidden}`)).toBe("Good post.");
    expect(visibleText(`Good${hidden}post.`)).toHaveLength("Good post.".length);
  });

  it.each([
    ["a Japanese indent", "\u3000今日は。\n\u3000明日は。"],
    ["a Chinese indent", "\u3000\u3000今天。\n\u3000\u3000明天。\r\n\u3000\u3000好。"],
    ["the line between words in Ogham", "\u1681\u1680\u1680\u1682\u1680\n\u1680"],
    ["a Japanese space between names", "山田\u3000太郎"],
    ["French punctuation", "Vraiment\u202f? \u00ab\u00a0oui\u00a0\u00bb"],
    ["a number with its unit", "12\u202f000\u00a0km, 5\u2009%"],
    ["words in Braille", "\u2813\u2811\u2800\u283a\u2815"],
    ["a table in Braille", "\u2813\u2800\u2800\u2811\n\u2800\u2800\u283a\u2815"],
    ["an indent of code", "if a:\n\t\treturn  b\n    c  \n"],
    ["Mongolian with its narrow space", "\u182e\u1823\u202f\u1836\u1822"],
  ])("%s stays", (_, text) => {
    expect(visibleText(text)).toBe(text);
  });
});

describe("over all of Unicode", () => {
  const LAST = 0x10ffff;
  const isHalf = (code: number) => code >= 0xd800 && code <= 0xdfff;
  const all = Array.from({ length: LAST + 1 }, (_, code) => code)
    .filter((code) => !isHalf(code))
    .map((code) => String.fromCodePoint(code));
  /** What browsers draw nothing for, and what they may draw nothing for. */
  const IGNORED = /[\p{Default_Ignorable_Code_Point}\u070f\u{13430}-\u{1343f}]/u;
  const between = (repeat: number, left: string) =>
    visibleText(all.map((one) => `${left}${one.repeat(repeat)}`).join("|") + "|");

  it("no sign that nobody sees stays in a Latin word", () => {
    expect(between(1, "a").match(new RegExp(IGNORED, "gu"))).toBeNull();
  });

  it("no sign that nobody sees stays after a Han character, so none can carry a message", () => {
    expect(between(1, "\u845b").match(new RegExp(IGNORED, "gu"))).toBeNull();
  });

  it.each(["a", "\u1820", "\u2764", "\u{1f3f4}", "\u845b", "\u0915", " "])(
    "after %j a row of one sign never becomes more than one",
    (left) => expect(between(4, left)).not.toMatch(new RegExp(`(${IGNORED.source})\\1`, "u")),
  );

  it("a sign of format that stays in a Latin word is one that is drawn", () => {
    const format = between(1, "a").match(/\p{Cf}/gu) ?? [];
    const ARABIC = "0600 0601 0602 0603 0604 0605 06dd 0890 0891 08e2";
    const KAITHI = "110bd 110cd";
    expect(format.map((one) => one.codePointAt(0)?.toString(16).padStart(4, "0"))).toEqual(
      `${ARABIC} ${KAITHI}`.split(" "),
    );
  });

  /** How many different rows can stay after a letter, counted with rows of up to two signs. */
  it.each([
    ["a Latin letter", "a", 1],
    ["a digit", "1", 1],
    ["a Han character", "\u845b", 1],
    ["an Arabic letter", "\u0628", 3],
    ["an emoji", "\u2764", 6],
    ["a Syriac letter", "\u0710", 6],
    ["a Mongolian letter", "\u1820", 20],
  ])("after %s at most so many rows can stay", (_, left, most) => {
    const signs = all.filter(
      (one) => IGNORED.test(one) && visibleText(left + one + left) !== left + left,
    );
    const rows = ["", ...signs, ...signs.flatMap((a) => signs.map((b) => a + b))];
    expect(new Set(rows.map((row) => visibleText(`${left}${row}${left}`))).size).toBe(most);
  });

  it("every sign that can be seen stays", () => {
    const CONTROL = /[\p{Cc}\ufff9-\ufffb]/u;
    const seen = all.filter((one) => !IGNORED.test(one) && !CONTROL.test(one)).join("a");
    expect(visibleText(seen) === seen).toBe(true);
  });

  it("a second look changes nothing", () => {
    const once = visibleText(all.join("") + all.toReversed().join(""));
    expect(visibleText(once) === once).toBe(true);
  });
});
