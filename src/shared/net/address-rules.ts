import { parseAddress } from "@/shared/lib/address";

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1"]);
const LINKEDIN_HOST = /(?:^|\.)linkedin\.com\.?$/;

/** Whether this address is on the user's own computer. */
export const isLoopback = ({ hostname }: URL): boolean => LOOPBACK_HOSTS.has(hostname);

export const isLinkedIn = ({ hostname }: URL): boolean => LINKEDIN_HOST.test(hostname);

/**
 * The address rules of SR-16, also for checking a setting before it is saved: HTTPS, or HTTP on this
 * computer; no user name, password or fragment; never LinkedIn. Null: Luddy sends nothing there.
 */
export function allowedAddress(text: string): URL | null {
  const address = parseAddress(text);
  if (!address) return null;
  const { protocol, username, password } = address;
  const isSafe = protocol === "https:" || (protocol === "http:" && isLoopback(address));
  // `hash` is also empty for an address that ends in `#`.
  const hasExtras = username !== "" || password !== "" || text.includes("#");
  return isSafe && !hasExtras && !isLinkedIn(address) ? address : null;
}
