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
  [
    "a row of variants after a Han character",
    "\u845b\u{e0100}\u{e0101}\u{e0102}\u57ce",
    "\u845b\u{e0100}\u57ce",
  ],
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
  ["Japanese with a form of a character", "\u845b\u{e0100}\u57ce\u5e02"],
  [
    "Tamil, Kannada and Malayalam",
    "\u0b95\u0bcd\u200c\u0bb7 \u0cb0\u0ccd\u200d\u0caf \u0d28\u0d4d\u200d\u0d2e",
  ],
  ["Khmer", "\u1797\u17b6\u179f\u17b6\u1781\u17d2\u1798\u17c2\u179a"],
  ["a joiner that shapes the end of a word", "\u0d28\u0d4d\u200d \u0647\u200d"],
  ["Mongolian with its shapes", "\u1820\u180b\u1828\u180e\u1820 \u1822\u180b\u180e\u1821"],
  ["Arabic and lines", "\u0627\u0644\u0633\u0644\u0627\u0645\n\tab\r\n"],
])("keeps %s", (_, text) => expect(visibleText(text)).toBe(text));

describe("over all of Unicode", () => {
  const LAST = 0x10ffff;
  const isHalf = (code: number) => code >= 0xd800 && code <= 0xdfff;
  const all = Array.from({ length: LAST + 1 }, (_, code) => code)
    .filter((code) => !isHalf(code))
    .map((code) => String.fromCodePoint(code));
  /** What browsers draw nothing for. */
  const IGNORED = /\p{Default_Ignorable_Code_Point}/u;
  const between = (repeat: number, left: string) =>
    visibleText(all.map((one) => `${left}${one.repeat(repeat)}`).join("|") + "|");

  it("no sign that nobody sees stays in a Latin word", () => {
    expect(between(1, "a").match(new RegExp(IGNORED, "gu"))).toBeNull();
  });

  it("after a Han character one form may stay, and nothing else", () => {
    const kept = between(1, "\u845b").match(new RegExp(IGNORED, "gu")) ?? [];
    expect(kept).toHaveLength(240);
    expect(kept.every((one) => /[\u{e0100}-\u{e01ef}]/u.test(one))).toBe(true);
  });

  it.each(["a", "\u1820", "\u2764", "\u{1f3f4}", "\u845b", "\u0915", " "])(
    "after %j a row of one sign never becomes more than one",
    (left) => expect(between(4, left)).not.toMatch(new RegExp(`(${IGNORED.source})\\1`, "u")),
  );

  it("every sign that can be seen stays", () => {
    const CONTROL = /[\p{Cc}\ufff9-\ufffb]/u;
    const seen = all.filter((one) => !IGNORED.test(one) && !CONTROL.test(one)).join("");
    expect(visibleText(seen) === seen).toBe(true);
  });

  it("a second look changes nothing", () => {
    const once = visibleText(all.join("") + all.toReversed().join(""));
    expect(visibleText(once) === once).toBe(true);
  });
});
