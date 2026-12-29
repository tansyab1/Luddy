/**
 * Every failure that Luddy can report. Texts and actions are in `src/shared/i18n/en/errors.ts`.
 * An error never holds text from a provider: `reason` is a short code word for diagnostics.
 */
import { z } from "zod";

// Zod would try `new Function` to check faster. The CSP forbids that and reports each attempt. This
// is the first module with schemas, so the setting applies to all of them.
z.config({ jitless: true });

/** Request errors of ux-spec §6.2, and E14 of RS-02. */
export const ERROR_CODES = [
  "E1",
  "E2",
  "E3",
  "E4",
  "E5",
  "E6",
  "E7",
  "E8",
  "E9",
  "E10",
  "E11",
  "E12",
  "E13",
  "E14",
] as const;

/** Why the worker refused a request before anything was sent (RS-16). */
export const POLICY_REASONS = [
  "destination_changed",
  "consent_missing",
  "mode_off",
  "notice_needed",
  "busy",
  "rate_limited",
  "messaging_page",
  "only_links",
  "invalid_request",
] as const;

export const PROVIDER_TYPES = ["openai", "anthropic", "gemini", "compatible", "ollama"] as const;
/** Every service that Luddy knows. `build-parts.ts` says which of them are in this build. */
export const KNOWN_SEARCH_SERVICES = ["tavily"] as const;

export const providerType = z.enum(PROVIDER_TYPES);
export const searchServiceId = z.enum(KNOWN_SEARCH_SERVICES);

const codeWord = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);

export const appError = z.discriminatedUnion("code", [
  z.strictObject({
    code: z.enum(ERROR_CODES),
    reason: codeWord,
    provider: z.union([providerType, searchServiceId]).optional(),
  }),
  z.strictObject({ code: z.literal("policy"), reason: z.enum(POLICY_REASONS) }),
]);

export type ErrorCode = (typeof ERROR_CODES)[number];
export type PolicyReason = (typeof POLICY_REASONS)[number];
export type ProviderType = z.infer<typeof providerType>;
export type SearchServiceId = z.infer<typeof searchServiceId>;
export type AppError = z.infer<typeof appError>;

/** Thrown by worker code to give the asking screen this error. Its message holds no other text. */
export class AppFailure extends Error {
  override readonly name = "AppFailure";

  constructor(readonly error: AppError) {
    super(`${error.code}: ${error.reason}`);
  }
}
