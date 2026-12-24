import { HAS_GEMINI } from "@/shared/config/build-parts";
import type { ProviderType } from "@/shared/messaging/errors";
import { allowedAddress } from "@/shared/net/address-rules";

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
