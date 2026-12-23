/** Cleaning of model text (SR-11), and the gaps that the user must fill in (RS-19). */
import { drafting } from "@/shared/i18n/en/drafting";

const LINE_BREAK = /\r\n?|\u2028|\u2029/g;
/**
 * Joiners and emoji variants that belong to the writing: between two emoji, after an emoji, and
 * between letters of scripts that use them. Everywhere else they could hide a message.
 */
const NEEDED =
  /(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f])\u200d(?=\p{Extended_Pictographic})|(?<=[\p{Extended_Pictographic}#*\d])\ufe0f|(?<=[\p{Script=Arabic}\p{Script=Devanagari}])[\u200c\u200d](?=[\p{Script=Arabic}\p{Script=Devanagari}])/u;
/** Everything without a shape of its own, and characters that change the direction. */
const HIDDEN = /[\p{Default_Ignorable_Code_Point}\ufff9-\ufffb]|(?![\n\t])\p{Cc}/u;
const NEEDED_OR_HIDDEN = new RegExp(`(${NEEDED.source})|${HIDDEN.source}`, "gu");

/** Text that shows everything it holds. */
export const withoutHidden = (text: string): string =>
  text
    .replace(LINE_BREAK, "\n")
    .replace(NEEDED_OR_HIDDEN, (_hidden, needed: string | undefined) => needed ?? "");

// Web addresses
/**
 * Bare names count only with one of these endings in small or in capital letters, or with a path.
 * "Node.js" is no address, and neither is a full stop without a space after it: "sold it.In 2020".
 */
const ENDINGS =
  "com|org|net|edu|gov|info|biz|io|ai|app|dev|co|me|xyz|site|online|shop|link|blog|eu|uk|us|ca|de|fr|es|it|nl|be|ch|at|se|no|dk|fi|pl|ru|ua|cn|jp|kr|in|br|au|tr|vn|id|th";
const NOT_IN_ADDRESS = "\\s<>\"'“”‘’«»\\[\\]()（）。，、；！？」』】";
const WITH_SCHEME = `[a-zA-Z][a-zA-Z\\d+.-]{1,20}://[^${NOT_IN_ADDRESS}]+`;
const WITH_WWW = `[wW]{3}\\.[^${NOT_IN_ADDRESS}]+`;
const LABEL = "[a-zA-Z\\d](?:[a-zA-Z\\d-]{0,62})";
const PATH = "[/?#][\\x21-\\x7e]*";
const BARE = `(?<![a-zA-Z\\d.@-])(?:[\\w.+-]{1,64}@)?(?:${LABEL}\\.){1,8}(?:(?:${ENDINGS}|${ENDINGS.toUpperCase()})(?![a-zA-Z\\d-])(?::\\d+)?(?:${PATH})?|[a-zA-Z]{2,24}(?::\\d+)?${PATH})`;
const ADDRESS = new RegExp(`${WITH_SCHEME}|${WITH_WWW}|${BARE}`, "g");
/** Ends the sentence and not the address. */
const LAST_MARKS = /[.,;:!?)\]]+$/;

const withoutLastMarks = (address: string) => address.replace(LAST_MARKS, "");

export const addressesIn = (text: string): readonly string[] =>
  (text.match(ADDRESS) ?? []).map(withoutLastMarks);

const MARKDOWN_LINK = /\[([^[\]\n]{1,200})\]\(([^()\s]{1,2000})\)/g;

/**
 * A draft as the user may see it. An address that the user did not write becomes a gap (AC-005d).
 * `ownAddresses`: the ones that the user did write.
 */
export function cleanDraft(text: string, ownAddresses: readonly string[] = []): string {
  const gap = drafting.linkGap;
  return withoutHidden(text)
    .replaceAll("［", "[")
    .replaceAll("］", "]")
    .replace(MARKDOWN_LINK, "$1 $2")
    .replace(ADDRESS, (found) => {
      const address = withoutLastMarks(found);
      return ownAddresses.includes(address) ? found : gap + found.slice(address.length);
    })
    .replaceAll(`[${gap}]`, gap)
    .trim();
}

// Gaps
/** Counted in characters as people see them in a list of code points, not in UTF-16 units. */
const GAP = /\[(?=[^[\]]*[^\s[\]])[^[\]]{2,80}\]/gu;

export type Gap = Readonly<{ start: number; end: number }>;

/** Where the text still needs the user, as positions for a selection in its field. */
export const findGaps = (text: string): readonly Gap[] =>
  Array.from(text.matchAll(GAP), ({ index, 0: gap }) => ({
    start: index,
    end: index + gap.length,
  }));
