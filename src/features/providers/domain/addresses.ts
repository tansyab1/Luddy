import { HAS_GEMINI } from "@/shared/config/build-parts";
import type { ProviderType } from "@/shared/messaging/errors";
import { parseAddress } from "@/shared/lib/address";
import { allowedAddress, isLinkedIn, isLoopback } from "@/shared/net/address-rules";

export const GEMINI_ORIGIN = "https://generativelanguage.googleapis.com";

/** Providers with one address. The user cannot change it, and a key for one goes nowhere else. */
export const FIXED_ORIGINS = {
  openai: "https://api.openai.com",
  anthropic: "https://api.anthropic.com",
  // A build without Gemini does not contain its address (AC-030c).
  ...(HAS_GEMINI && { gemini: GEMINI_ORIGIN }),
} as const satisfies Partial<Record<ProviderType, string>>;

/** The address to save for this provider. Null: it may not be used. */
export function providerAddress(provider: ProviderType, baseUrl: string): URL | null {
  const fixed: Partial<Record<ProviderType, string>> = FIXED_ORIGINS;
  const isForeign = fixed[provider] !== undefined && baseUrl !== fixed[provider];
  return isForeign ? null : allowedAddress(baseUrl);
}

/** The longest address that a message may hold. */
const ADDRESS_MAX_CHARS = 2_048;
const isWeb = ({ protocol }: URL) => protocol === "https:" || protocol === "http:";

export type AddressProblem = "incomplete" | "needs-https" | "extras" | "linkedin";

/** Which rule an address breaks, so that its field can say so. Null: it may be used. */
export function addressProblem(text: string): AddressProblem | null {
  const address = parseAddress(text);
  if (!address || !isWeb(address) || text.length > ADDRESS_MAX_CHARS) return "incomplete";
  if (isLinkedIn(address)) return "linkedin";
  if (address.protocol === "http:" && !isLoopback(address)) return "needs-https";
  return allowedAddress(text) ? null : "extras";
}

export function isOnThisComputer(baseUrl: string): boolean {
  const address = parseAddress(baseUrl);
  return address !== null && isLoopback(address);
}
