import type { ProviderType } from "@/shared/messaging/errors";
import { allowedAddress } from "@/shared/net/address-rules";

/** Providers with one address. The user cannot change it, and a key for one goes nowhere else. */
export const FIXED_ORIGINS = {
  openai: "https://api.openai.com",
} as const satisfies Partial<Record<ProviderType, string>>;

/** The address to save for this provider. Null: it may not be used. */
export function providerAddress(provider: ProviderType, baseUrl: string): URL | null {
  const fixed: Partial<Record<ProviderType, string>> = FIXED_ORIGINS;
  const isForeign = fixed[provider] !== undefined && baseUrl !== fixed[provider];
  return isForeign ? null : allowedAddress(baseUrl);
}
