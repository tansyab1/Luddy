/**
 * What a provider's failure means for the user (architecture §7.3, "Error mapping"). The input is a
 * status and code words. The provider's own text is never looked at and never passed on.
 */
import { AppFailure, type ErrorCode, type ProviderType } from "@/shared/messaging/errors";
import type { NetworkFailureReason } from "@/shared/net/network-failure";

/** `reason` is Luddy's own code word for diagnostics. */
export type Problem = Readonly<{ code: ErrorCode; reason: string }>;

/** The words of OpenAI's documentation. Endpoints that copy its interface use the same ones. */
const WORDS: ReadonlyMap<string, Problem> = new Map(
  Object.entries({
    invalid_api_key: { code: "E1", reason: "invalid_key" },
    model_not_found: { code: "E2", reason: "unknown_model" },
    insufficient_quota: { code: "E3", reason: "quota" },
    credit_balance_exhausted: { code: "E3", reason: "no_credit" },
    organization_spend_limit_exceeded: { code: "E3", reason: "spend_limit" },
    project_spend_limit_exceeded: { code: "E3", reason: "spend_limit" },
    api_key_spend_limit_exceeded: { code: "E3", reason: "spend_limit" },
    organization_usage_limit_exceeded: { code: "E3", reason: "usage_limit" },
    server_error: { code: "E6", reason: "server_error" },
    server_is_overloaded: { code: "E6", reason: "overloaded" },
    rate_limit_exceeded: { code: "E7", reason: "rate_limit" },
    slow_down: { code: "E7", reason: "rate_limit" },
    context_length_exceeded: { code: "E14", reason: "text_too_long" },
  } satisfies Record<string, Problem>),
);

const knownProblem = (words: readonly string[], allowed?: readonly ErrorCode[]) =>
  words
    .flatMap((word) => WORDS.get(word) ?? [])
    .find(({ code }) => !allowed || allowed.includes(code));

/** An answer with an error status. The status decides; words only tell apart what it leaves open. */
export function statusProblem(status: number, words: readonly string[]): Problem {
  if (status >= 500) return { code: "E6", reason: "server_error" };
  if (status === 401) return { code: "E1", reason: "invalid_key" };
  if (status === 429) {
    return knownProblem(words, ["E3"]) ?? { code: "E7", reason: "rate_limit" };
  }
  const known = status === 404 || status === 400 ? knownProblem(words, ["E2", "E14"]) : undefined;
  return known ?? { code: "E9", reason: "unexpected_status" };
}

/** An error that came inside an answer with a good status. */
export const wordProblem = (words: readonly string[]): Problem =>
  knownProblem(words) ?? { code: "E9", reason: "provider_failed" };

type Place = Readonly<{ isOnline: boolean; isLoopback: boolean }>;

const NETWORK_CODES: Partial<Record<NetworkFailureReason, ErrorCode>> = {
  connection_failed: "E6",
  redirect_refused: "E6",
  // Only the key can make a header that cannot be sent.
  invalid_request: "E1",
};

export function networkProblem(
  reason: NetworkFailureReason,
  { isOnline, isLoopback }: Place,
): Problem {
  const isLost = reason === "connection_failed" || reason === "broken_stream";
  if (isLost && !isOnline && !isLoopback) return { code: "E5", reason };
  return { code: NETWORK_CODES[reason] ?? "E9", reason };
}

export const providerFailure = (provider: ProviderType, { code, reason }: Problem) =>
  new AppFailure({ code, reason, provider });
