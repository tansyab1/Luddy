/** A name of its own, so that it never meets a font of the page. The tokens name it first. */
const FAMILY = "Luddy Inter";

type FontPart = Readonly<{ data: string; range: string }>;

/**
 * A font must be registered in the page, because Chrome has none that belongs to a shadow root. From
 * bytes, because the page's own rules can forbid any address.
 */
export function registerFont(parts: readonly FontPart[]): void {
  if ([...document.fonts].some(({ family }) => family.replaceAll('"', "") === FAMILY)) return;
  for (const { data, range } of parts) {
    const bytes = Uint8Array.from(atob(data.slice(data.indexOf(",") + 1)), (one) =>
      one.charCodeAt(0),
    );
    document.fonts.add(
      new FontFace(FAMILY, bytes.buffer, { weight: "100 900", unicodeRange: range }),
    );
  }
}
