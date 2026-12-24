/**
 * What a provider's failure means for the user (architecture §7.3, "Error mapping"). The input is a
 * status and code words. The provider's own text is never passed on.
 */
import { z } from "zod";
import {
  AppFailure,
  type ErrorCode,
  type ProviderType,
  type SearchServiceId,
} from "@/shared/messaging/errors";
import type { NetworkFailureReason } from "@/shared/net/network-failure";

/** `reason` is Luddy's own code word for diagnostics. */
export type Problem = Readonly<{ code: ErrorCode; reason: string }>;

/** How one provider names its errors. Its adapter has them, except those that several share. */
export type ErrorRules = Readonly<{
  /** What a status means if no word says more. 5xx is always E6. */
  statuses: Readonly<Partial<Record<number, Problem>>>;
  words: ReadonlyMap<string, Problem>;
  /** A status that does not say enough, and what a word may make of it. */
  openStatuses: Readonly<Partial<Record<number, readonly ErrorCode[]>>>;
  /** For meanings that have no code word: documented phrases, and the word that Luddy uses for them. */
  phrases?: readonly (readonly [phrase: RegExp, word: string])[];
  /** Where a lost connection means something else than for a service on the internet. */
  network?: Partial<Record<NetworkFailureReason, ErrorCode>>;
}>;

export const errorWords = (words: Readonly<Record<string, Problem>>): ErrorRules["words"] =>
  new Map(Object.entries(words));

const INVALID_KEY: Problem = { code: "E1", reason: "invalid_key" };
const RATE_LIMIT: Problem = { code: "E7", reason: "rate_limit" };

/** What these statuses mean for every provider except OpenAI, which uses fewer of them. */
export const COMMON_STATUSES: ErrorRules["statuses"] = {
  401: INVALID_KEY,
  402: { code: "E3", reason: "no_credit" },
  403: INVALID_KEY,
  404: { code: "E2", reason: "unknown_model" },
  429: RATE_LIMIT,
};

/** The words of OpenAI's documentation. Endpoints that copy its interface use the same ones. */
export const OPENAI_RULES: ErrorRules = {
  statuses: { 401: INVALID_KEY, 429: RATE_LIMIT },
  openStatuses: { 400: ["E2", "E14"], 404: ["E2", "E14"], 429: ["E3"] },
  words: errorWords({
    invalid_api_key: INVALID_KEY,
    model_not_found: { code: "E2", reason: "unknown_model" },
    insufficient_quota: { code: "E3", reason: "quota" },
    credit_balance_exhausted: { code: "E3", reason: "no_credit" },
    organization_spend_limit_exceeded: { code: "E3", reason: "spend_limit" },
    project_spend_limit_exceeded: { code: "E3", reason: "spend_limit" },
    api_key_spend_limit_exceeded: { code: "E3", reason: "spend_limit" },
    organization_usage_limit_exceeded: { code: "E3", reason: "usage_limit" },
    server_error: { code: "E6", reason: "server_error" },
    server_is_overloaded: { code: "E6", reason: "overloaded" },
    rate_limit_exceeded: RATE_LIMIT,
    slow_down: RATE_LIMIT,
    context_length_exceeded: { code: "E14", reason: "text_too_long" },
  }),
};

const errorShape = z
  .object({
    code: z.unknown(),
    type: z.unknown(),
    details: z.object({ error_code: z.unknown() }).partial().catch({}),
    message: z.unknown(),
  })
  .partial();

/**
 * The code words of an `error` field. Most providers send an object, Ollama sends a text. A text is
 * only compared with the known phrases: nothing of it leaves this function.
 */
export function wordsOfError(error: unknown, { phrases = [] }: ErrorRules): readonly string[] {
  const isText = typeof error === "string";
  const { data = {} } = errorShape.safeParse(error);
  const text = isText ? error : data.message;
  const known = typeof text === "string" ? phrases.filter(([phrase]) => phrase.test(text)) : [];
  // The more exact word first.
  return [...known.map(([, word]) => word), data.details?.error_code, data.code, data.type].filter(
    (word) => typeof word === "string",
  );
}

const knownProblem = (
  words: readonly string[],
  rules: ErrorRules,
  allowed?: readonly ErrorCode[],
): Problem | undefined =>
  words
    .flatMap((word) => rules.words.get(word) ?? [])
    .find(({ code }) => !allowed || allowed.includes(code));

/** An answer with an error status. The status decides; words only tell apart what it leaves open. */
export function statusProblem(
  status: number,
  words: readonly string[],
  rules: ErrorRules = OPENAI_RULES,
): Problem {
  if (status >= 500) return { code: "E6", reason: "server_error" };
  const allowed = rules.openStatuses[status];
  const known = allowed && knownProblem(words, rules, allowed);
  return known ?? rules.statuses[status] ?? { code: "E9", reason: "unexpected_status" };
}

/** An error that came inside an answer with a good status. */
export const wordProblem = (words: readonly string[], rules: ErrorRules = OPENAI_RULES): Problem =>
  knownProblem(words, rules) ?? { code: "E9", reason: "provider_failed" };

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
  { network }: Pick<ErrorRules, "network"> = {},
): Problem {
  const own = network?.[reason];
  if (own) return { code: own, reason };
  const isLost = reason === "connection_failed" || reason === "broken_stream";
  if (isLost && !isOnline && !isLoopback) return { code: "E5", reason };
  return { code: NETWORK_CODES[reason] ?? "E9", reason };
}

/** A search service fails in the same ways as a provider. */
export const providerFailure = (
  provider: ProviderType | SearchServiceId,
  { code, reason }: Problem,
) => new AppFailure({ code, reason, provider });
