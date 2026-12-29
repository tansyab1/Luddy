/** Null if it is not an address. (`URL.canParse` exists from Chrome 120 on; Luddy supports 116.) */
export function parseAddress(text: string | undefined): URL | null {
  try {
    return new URL(text ?? "");
  } catch {
    return null;
  }
}

/**
 * Private conversations, wherever they are in the path: LinkedIn puts a language or a product before
 * them. Invitations count too, because they can hold a private note: the whole of My Network, which
 * lists them and shows no posts, and the page on which a note is written. So does the chat of Sales
 * Navigator. A part may have parameters, as in `/messaging;x`. Luddy does nothing there, in any mode
 * (NR-107).
 */
const MESSAGING_PART =
  /(?:^|\/)(?:messaging|inbox|mynetwork|custom-invite|sales(?:;[^/]*)?\/+chat)(?:[/;]|$)/i;
const ENCODED = /%[\da-f]{2}/i;

/**
 * `path` is the `pathname` of an address. One that cannot be decoded, or that is still encoded after
 * it was decoded once, counts as private.
 */
export function isMessagingPath(path: string): boolean {
  try {
    const decoded = decodeURIComponent(path);
    return ENCODED.test(decoded) || MESSAGING_PART.test(decoded);
  } catch {
    return true;
  }
}
