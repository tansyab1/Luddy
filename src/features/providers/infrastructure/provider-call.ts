/** The part that every adapter shares: access, key, one guarded request, and clean errors. */
import { AppFailure, type ProviderType, type SearchServiceId } from "@/shared/messaging/errors";
import { allowedAddress, isLoopback } from "@/shared/net/address-rules";
import type { GuardedFetch, GuardedRequest, GuardedResponse } from "@/shared/net/guarded-fetch";
import { NetworkFailure } from "@/shared/net/network-failure";
import {
  type ErrorRules,
  networkProblem,
  OPENAI_RULES,
  type Problem,
  providerFailure,
  statusProblem,
  wordsOfError,
} from "../domain/errors";
import type { CallContext, ModelProvider } from "../domain/provider";

export type ProviderDeps = Readonly<{
  fetch: GuardedFetch;
  /** Whether Chrome lets Luddy reach this origin. */
  hasAccess: (origin: string) => Promise<boolean>;
  isOnline: () => boolean;
}>;
export type ProviderFactory = (deps: ProviderDeps) => ModelProvider;

type Call<T> = Readonly<{
  /** The key is asked for with the origin of this address, so the two cannot differ. */
  url: string;
  method: GuardedRequest["method"];
  headers: (key: string) => Readonly<Record<string, string>>;
  /** For a program on the user's computer: no key is asked for, and `headers` gets an empty one. */
  isWithoutKey?: boolean;
  body?: unknown;
  /** Runs once Chrome allows the address, before the key is lent. If it fails, nothing is sent. */
  checkFirst?: (address: URL, signal: AbortSignal) => Promise<void>;
  /** Reads the answer to its end. It gets only answers with a good status. */
  read: (response: GuardedResponse) => Promise<T>;
}>;

/**
 * The code words of an error answer. Its text stays here. A body that cannot be read has none, and
 * the status alone says what went wrong. If the job was stopped, `cleaned` sees that itself.
 */
async function wordsOf(response: GuardedResponse, rules: ErrorRules): Promise<readonly string[]> {
  try {
    const body = JSON.parse(await response.text()) as { error?: unknown } | null;
    return wordsOfError(body?.error, rules);
  } catch {
    return [];
  }
}

const isGood = ({ status }: GuardedResponse) => status >= 200 && status < 300;

type Fail = (problem: Problem) => AppFailure;

/** What the caller may see of an error. Cancelling stays what it is: nobody waits for a text. */
const cleanerFor =
  (deps: ProviderDeps, rules: ErrorRules, fail: Fail) =>
  (error: unknown, signal: AbortSignal, address: URL): Error => {
    const cause: unknown = signal.aborted ? signal.reason : error;
    if (cause instanceof AppFailure) {
      return cause.error.code === "policy" ? cause : fail(cause.error);
    }
    if (signal.aborted) return new NetworkFailure("aborted");
    if (!(error instanceof NetworkFailure)) return fail({ code: "E9", reason: "unusable_answer" });
    const place = { isOnline: deps.isOnline(), isLoopback: isLoopback(address) };
    return fail(networkProblem(error.reason, place, rules));
  };

export function createProviderCall(
  provider: ProviderType | SearchServiceId,
  deps: ProviderDeps,
  rules: ErrorRules = OPENAI_RULES,
) {
  const fail: Fail = (problem) => providerFailure(provider, problem);

  const cleaned = cleanerFor(deps, rules, fail);

  return async <T>(
    call: Call<T>,
    { signal, withKey }: Pick<CallContext, "signal" | "withKey">,
  ): Promise<T> => {
    const { url, method, headers, isWithoutKey = false, checkFirst, body, read } = call;
    const address = allowedAddress(url);
    if (!address) throw fail({ code: "E9", reason: "address_refused" });
    const { origin } = address;
    if (!(await deps.hasAccess(origin))) throw fail({ code: "E13", reason: "no_access" });
    await checkFirst?.(address, signal).catch((error: unknown) => {
      throw cleaned(error, signal, address);
    });
    // The vault replaces every foreign error, so they are made clean before they reach it.
    const ask = async (key: string): Promise<T> => {
      try {
        const response = await deps.fetch({
          url,
          origin,
          method,
          headers: headers(key),
          signal,
          ...(body !== undefined && { body: JSON.stringify(body) }),
        });
        if (!isGood(response)) {
          throw fail(statusProblem(response.status, await wordsOf(response, rules), rules));
        }
        return await read(response);
      } catch (error) {
        throw cleaned(error, signal, address);
      }
    };
    return isWithoutKey ? ask("") : withKey(origin, ask);
  };
}
