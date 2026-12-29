import { isMessagingPath } from "@/shared/lib/address";
import type { PageKind } from "../../domain/page-adapter";
import { first } from "./dom";
import { REGION } from "./signals";

// ASSUMPTION (C1): the only addresses that Luddy takes for a page with posts.
const FEED_ADDRESS = /^\/feed\/?$/;
const POST_ADDRESS = /^\/(?:posts|feed\/update)\/[^/]/;

function kindOfAddress(path: string): PageKind {
  if (isMessagingPath(path)) return "messaging";
  if (FEED_ADDRESS.test(path)) return "feed";
  return POST_ADDRESS.test(path) ? "post" : "unknown";
}

/** `location` cannot be replaced by the page, and it follows a change without a page load. */
export function classifyPage(): PageKind {
  const kind = kindOfAddress(location.pathname);
  if (kind === "messaging" || kind === "unknown") return kind;
  return first(document, REGION) ? kind : "unknown";
}
