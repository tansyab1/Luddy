/**
 * Text from a page or the clipboard without the signs that nobody sees. A model reads them all the
 * same: words in tag characters, or a turned direction, would be sent although the user cannot see
 * them. Kept are the joiners of emoji and scripts, and the three flags that are written with tags.
 */
const TAG_FLAGS = ["gbeng", "gbsct", "gbwls"]
  .map((name) =>
    [...name].map((one) => `\\u{${(0xe0000 + one.charCodeAt(0)).toString(16)}}`).join(""),
  )
  .join("|");

const INVISIBLE = [
  // Control characters except tab and the ends of a line.
  "[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f-\\u009f]",
  // Without width, or for the direction of the text.
  "[\\u00ad\\u034f\\u061c\\u180e\\u200b\\u200e\\u200f\\u202a-\\u202e\\u2060-\\u206f\\ufeff]",
  // Blank letters, and notes about other text.
  "[\\u115f\\u1160\\u3164\\uffa0\\ufff0-\\ufffb\\u{1d173}-\\u{1d17a}\\u{e0000}-\\u{e0fff}]",
  // One of these after a letter or an emoji means something. A row of them can hide a text.
  "(?<=[\\u200c\\u200d])[\\u200c\\u200d]",
  "[\\ufe00-\\ufe0d]|(?<!\\p{Emoji})[\\ufe0e\\ufe0f]",
].join("|");

const PATTERN = new RegExp(`(?<=\\u{1f3f4})((?:${TAG_FLAGS})\\u{e007f})|${INVISIBLE}`, "gu");

export const visibleText = (text: string): string =>
  text.replace(PATTERN, (_, flag: string | undefined) => flag ?? "");
