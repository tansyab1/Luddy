/**
 * Text from a page or the clipboard without the signs that nobody sees. A model reads them all the
 * same: words in tag characters, or in a row of variants, would be sent although the user cannot see
 * them.
 *
 * The rule: whatever Unicode tells a browser to draw nothing for goes, with the control characters. A
 * sign that changes how the letter or emoji before it looks stays, but only there and only once, so a
 * row of them cannot hide a text.
 */
const CONTROL = "\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f-\\u009f\\ufff9-\\ufffb";
const INVISIBLE = `\\p{Default_Ignorable_Code_Point}${CONTROL}`;
/** Each row with the one visible sign before it, if there is one. */
const ROW = new RegExp(`([^${INVISIBLE}]?)([${INVISIBLE}]+)`, "gu");

/** The three flags that are written with tags. */
const FLAGS = ["gbeng", "gbsct", "gbwls"].map(
  (name) =>
    [...name].map((one) => String.fromCodePoint(0xe0000 + one.charCodeAt(0))).join("") +
    "\u{e007f}",
);
const BLACK_FLAG = "\u{1f3f4}";

const EMOJI = /^\p{Emoji}$/u;
const MONGOLIAN = /^(?=\p{L})\p{Script=Mongolian}$/u;
/** Joiners shape Arabic, Persian and Indic words, and make one emoji of several. */
const JOINABLE = /^[\p{L}\p{M}\p{N}\p{Emoji}]$/u;

/** What may stay of a row: a flag, or at most a form and then a joiner. */
function keptOf(before: string, row: string): string {
  const flag = before === BLACK_FLAG && FLAGS.find((one) => row.startsWith(one));
  if (flag) return flag;
  const isMongolian = MONGOLIAN.test(before);
  const form = isMongolian
    ? /[\u180b-\u180d\u180f]/.exec(row)
    : EMOJI.test(before) && /[\ufe0e\ufe0f]/.exec(row);
  const joiners = isMongolian ? /[\u180e\u200c\u200d]/ : /[\u200c\u200d]/;
  const joiner = JOINABLE.test(before) && joiners.exec(row);
  return `${form ? form[0] : ""}${joiner ? joiner[0] : ""}`;
}

export const visibleText = (text: string): string =>
  text.replace(ROW, (_, before: string, row: string) => before + keptOf(before, row));
