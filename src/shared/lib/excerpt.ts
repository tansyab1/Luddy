const EXCERPT_MAX_CHARS = 60;

/** The beginning of a text, on one line, to name it. */
export function excerptOf(text: string): string {
  const letters = Array.from(text.trim().replace(/\s+/g, " "));
  if (letters.length <= EXCERPT_MAX_CHARS) return letters.join("");
  return `${letters.slice(0, EXCERPT_MAX_CHARS).join("").trimEnd()}…`;
}
