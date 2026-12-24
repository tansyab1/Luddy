import { LINKEDIN_ORIGIN } from "@/shared/config/linkedin-access";
import { isMessagingPath, parseAddress } from "@/shared/lib/address";
import type { PublicState } from "@/shared/messaging/contracts";
import type { SessionStore } from "@/shared/storage/session-store";

/**
 * What stands beside the panel (R-024). Only for in-page mode, in which Luddy has access to LinkedIn:
 * without that Chrome names no address. The address decides about private messages, and never the
 * page itself.
 */
export async function pageBeside(
  session: Pick<SessionStore, "readPageState">,
  tabId: number,
): Promise<PublicState["page"]> {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const address = parseAddress(tab?.url);
  if (address?.origin !== LINKEDIN_ORIGIN) return "unknown";
  if (isMessagingPath(address.pathname)) return "messaging";
  return (await session.readPageState(tabId)) ?? "unknown";
}
