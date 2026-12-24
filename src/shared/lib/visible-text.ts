/**
 * Text from a page or the clipboard without the signs that nobody sees. A model reads them all the
 * same: words in tag characters, or in a row of variants, would be sent although the user cannot see
 * them.
 *
 * The rule: whatever Unicode tells a browser to draw nothing for goes, with the control characters. A
 * sign that changes how the letter or emoji before it looks stays, but only there and only once, so a
 * row of them cannot hide a text. This is the one rule for the screen, the store and every request.
 *
 * The forms of Han characters go too. There are 240 of them, so one after each character would carry a
 * whole message. The character stays, but the shape that the writer chose, as in some names, is lost.
 * So do the signs that place hieroglyphs: 16 of them, which a font may draw as nothing. Other signs of
 * format, such as the Arabic ones around a number, are drawn, so they hide nothing and stay.
 *
 * Some signs are drawn as empty space of another width: Unicode does not tell to ignore them, but two
 * widths in a row write a message that looks like a gap. One of them stays, as before a French
 * question mark. Of a row only one stays, and at the end of a line none. Two wide spaces stay at the
 * start of a line, because Chinese paragraphs begin so. Between the signs of Braille an empty cell is
 * a sign too, so rows of that one cell stay there. The space of Ogham is a drawn line, so it is an
 * ordinary sign here.
 *
 * What stays can still carry a little that nobody sees, and a long text more of it: up to 1.6 bits for
 * each letter of a script with joiners, 2.6 for an emoji or a Syriac letter, and 4.3 for a Mongolian
 * letter, whose spelling has four forms and three joiners. Between two words one of 15 kinds of space
 * can stay (4 bits), and rows of ordinary spaces, tabs and empty lines stay as they are.
 */
const CONTROL = "\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f-\\u009f\\ufff9-\\ufffb";
/** It marks a short form, has no width, and is not among the signs that Unicode tells to ignore. */
const SYRIAC_MARK = "\u070f";
const HIEROGLYPH_CONTROLS = "\\u{13430}-\\u{1343f}";
const INVISIBLE = `\\p{Default_Ignorable_Code_Point}${CONTROL}${SYRIAC_MARK}${HIEROGLYPH_CONTROLS}`;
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
/** Unicode counts these as emoji, but only the frame of a key makes them one. */
const KEY = /^[\d#*]$/;
const KEY_FRAME = "\u20e3";
const SYRIAC = /^\p{Script=Syriac}/u;
const MONGOLIAN = /^(?=\p{L})\p{Script=Mongolian}$/u;
/** An emoji can be made of several, with a joiner between two of them. */
const PICTURE = /^[\p{Extended_Pictographic}\p{Emoji_Modifier}]/u;

/**
 * Scripts whose letters change their shape beside another letter, so that joiners belong to the
 * spelling. In other scripts a joiner after each letter would only hide a message.
 */
const JOINED_SCRIPTS = [
  // Unicode's joining types: the cursive scripts.
  ...["Arabic", "Syriac", "Nko", "Mongolian", "Mandaic", "Manichaean", "Psalter_Pahlavi"],
  ...["Phags_Pa", "Sogdian", "Chorasmian", "Old_Uyghur", "Adlam", "Hanifi_Rohingya"],
  ...["Devanagari", "Bengali", "Gurmukhi", "Gujarati", "Oriya", "Tamil", "Telugu", "Kannada"],
  ...["Malayalam", "Sinhala", "Khmer", "Myanmar", "Balinese", "Javanese"],
];
const JOINED = new RegExp(
  `^(?=[\\p{L}\\p{M}])[${JOINED_SCRIPTS.map((name) => `\\p{Script_Extensions=${name}}`).join("")}]$`,
  "u",
);

const NOTHING = /(?!)/;
/** The form that a letter or an emoji can have. */
function formsOf(before: string, after: string): RegExp {
  if (MONGOLIAN.test(before)) return /[\u180b-\u180d\u180f]/;
  if (KEY.test(before)) return after.startsWith(KEY_FRAME) ? /\ufe0f/ : NOTHING;
  return EMOJI.test(before) ? /[\ufe0e\ufe0f]/ : NOTHING;
}
function joinersOf(before: string, after: string): RegExp {
  if (MONGOLIAN.test(before)) return /[\u180e\u200c\u200d]/;
  if (JOINED.test(before)) return /[\u200c\u200d]/;
  return PICTURE.test(before) && PICTURE.test(after) ? /\u200d/ : NOTHING;
}

/** What may stay of a row: a flag, or at most a form, then a joiner, then the Syriac mark. */
function keptOf(before: string, row: string, after: string): string {
  const flag = before === BLACK_FLAG && FLAGS.find((one) => row.startsWith(one));
  if (flag) return flag;
  const [form] = formsOf(before, after).exec(row) ?? [""];
  const [joiner] = joinersOf(before, after).exec(row) ?? [""];
  const hasMark = row.includes(SYRIAC_MARK) && (SYRIAC.test(before) || SYRIAC.test(after));
  return `${form}${joiner}${hasMark ? SYRIAC_MARK : ""}`;
}

const ODD_BLANK = "\\u00a0\\u2000-\\u200a\\u202f\\u205f\\u2800\\u3000";
const ODD = new RegExp(`[${ODD_BLANK}]`);
const BLANKS = new RegExp(`[ \\t${ODD_BLANK}]+`, "g");
/** The paragraphs of a Chinese text begin with two of these, those of a Japanese one with one. */
const WIDE_BLANKS = /^\u3000+$/;
const INDENT_MAX = 2;
const LINE_END = /^[\r\n\u2028\u2029]?$/;
const BRAILLE = /[\u2801-\u28ff]/;
const EMPTY_CELLS = /^\u2800+$/;

/** What may stay of a row of blanks. Rows of ordinary spaces and tabs are left alone. */
function blankOf(row: string, before: string, after: string): string {
  const [odd] = ODD.exec(row) ?? [];
  if (odd === undefined) return row;
  if (LINE_END.test(after)) return "";
  if (EMPTY_CELLS.test(row) && BRAILLE.test(before + after)) return row;
  if (row.length === 1) return row;
  if (LINE_END.test(before) && WIDE_BLANKS.test(row)) return row.slice(0, INDENT_MAX);
  return /[ \t]/.test(row) ? " " : odd;
}
const withoutBlankRows = (text: string): string =>
  text.replace(BLANKS, (row: string, place: number) =>
    blankOf(row, text.charAt(place - 1), text.charAt(place + row.length)),
  );

const withoutInvisible = (text: string): string =>
  text.replace(
    ROW,
    (all, before: string, row: string, place: number) =>
      before + keptOf(before, row, text.slice(place + all.length, place + all.length + 2)),
  );

export const visibleText = (text: string): string => withoutBlankRows(withoutInvisible(text));
