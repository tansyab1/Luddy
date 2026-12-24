/**
 * Text from a page or the clipboard without the signs that nobody sees. A model reads them all the
 * same: words in tag characters, or in a row of variants, would be sent although the user cannot see
 * them.
 *
 * The rule: whatever Unicode tells a browser to draw nothing for goes, with the control characters. A
 * sign that changes how the letter or emoji before it looks stays, but only there and only once, so a
 * row of them cannot hide a text. This is the one rule for the screen, the store and every request.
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
const HAN = /^\p{Unified_Ideograph}$/u;
/** An emoji can be made of several, with a joiner between two of them. */
const PICTURE = /^[\p{Extended_Pictographic}\p{Emoji_Modifier}]/u;

/**
 * Scripts whose letters change their shape beside another letter, so that joiners belong to the
 * spelling. In other scripts a joiner after each letter would only hide a message.
 */
const JOINED_SCRIPTS = [
  ...["Arabic", "Syriac", "Nko", "Mongolian"],
  ...["Devanagari", "Bengali", "Gurmukhi", "Gujarati", "Oriya", "Tamil", "Telugu", "Kannada"],
  ...["Malayalam", "Sinhala", "Khmer", "Myanmar", "Balinese", "Javanese"],
];
const JOINED = new RegExp(
  `^(?=[\\p{L}\\p{M}])[${JOINED_SCRIPTS.map((name) => `\\p{Script_Extensions=${name}}`).join("")}]$`,
  "u",
);

const NOTHING = /(?!)/;
/** The form that a letter or an emoji can have. */
function formsOf(before: string): RegExp {
  if (MONGOLIAN.test(before)) return /[\u180b-\u180d\u180f]/;
  if (HAN.test(before)) return /[\u{e0100}-\u{e01ef}]/u;
  return EMOJI.test(before) ? /[\ufe0e\ufe0f]/ : NOTHING;
}
function joinersOf(before: string, after: string): RegExp {
  if (MONGOLIAN.test(before)) return /[\u180e\u200c\u200d]/;
  if (JOINED.test(before)) return /[\u200c\u200d]/;
  return PICTURE.test(before) && PICTURE.test(after) ? /\u200d/ : NOTHING;
}

/** What may stay of a row: a flag, or at most a form and then a joiner. */
function keptOf(before: string, row: string, after: string): string {
  const flag = before === BLACK_FLAG && FLAGS.find((one) => row.startsWith(one));
  if (flag) return flag;
  const [form] = formsOf(before).exec(row) ?? [""];
  const [joiner] = joinersOf(before, after).exec(row) ?? [""];
  return `${form}${joiner}`;
}

export const visibleText = (text: string): string =>
  text.replace(
    ROW,
    (all, before: string, row: string, place: number) =>
      before + keptOf(before, row, text.slice(place + all.length, place + all.length + 2)),
  );
