/** The part that every adapter shares: access, key, one guarded request, and clean errors. */
import { z } from "zod";
import { AppFailure, type ProviderType } from "@/shared/messaging/errors";
import { allowedAddress, isLoopback } from "@/shared/net/address-rules";
import type { GuardedFetch, GuardedRequest, GuardedResponse } from "@/shared/net/guarded-fetch";
import { NetworkFailure } from "@/shared/net/network-failure";
import { networkProblem, type Problem, providerFailure, statusProblem } from "../domain/errors";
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
  body?: unknown;
  /** Reads the answer to its end. It gets only answers with a good status. */
  read: (response: GuardedResponse) => Promise<T>;
}>;

const errorBody = z.object({
  error: z.object({ code: z.unknown(), type: z.unknown() }).partial(),
});

/**
 * The code words of an error answer. Its text stays here. A body that cannot be read has none, and
 * the status alone says what went wrong. If the job was stopped, `cleaned` sees that itself.
 */
async function wordsOf(response: GuardedResponse): Promise<string[]> {
  try {
    const { error } = errorBody.parse(JSON.parse(await response.text()));
    return [error.code, error.type].filter((word) => typeof word === "string");
  } catch {
    return [];
  }
}

const isGood = ({ status }: GuardedResponse) => status >= 200 && status < 300;

export function createProviderCall(provider: ProviderType, deps: ProviderDeps) {
  const fail = (problem: Problem) => providerFailure(provider, problem);

  /** What the caller may see of an error. Cancelling stays what it is: nobody waits for a text. */
  const cleaned = (error: unknown, signal: AbortSignal, address: URL): Error => {
    const cause: unknown = signal.aborted ? signal.reason : error;
    if (cause instanceof AppFailure) {
      return cause.error.code === "policy" ? cause : fail(cause.error);
    }
    if (signal.aborted) return new NetworkFailure("aborted");
    return error instanceof NetworkFailure
      ? fail(
          networkProblem(error.reason, {
            isOnline: deps.isOnline(),
            isLoopback: isLoopback(address),
          }),
        )
      : fail({ code: "E9", reason: "unusable_answer" });
  };

  return async <T>(call: Call<T>, { signal, withKey }: CallContext): Promise<T> => {
    const { url, method, headers, body, read } = call;
    const address = allowedAddress(url);
    if (!address) throw fail({ code: "E9", reason: "address_refused" });
    const { origin } = address;
    if (!(await deps.hasAccess(origin))) throw fail({ code: "E13", reason: "no_access" });
    // The vault replaces every foreign error, so they are made clean before they reach it.
    return withKey(origin, async (key) => {
      try {
        const response = await deps.fetch({
          url,
          origin,
          method,
          headers: headers(key),
          signal,
          ...(body !== undefined && { body: JSON.stringify(body) }),
        });
        if (!isGood(response)) throw fail(statusProblem(response.status, await wordsOf(response)));
        return await read(response);
      } catch (error) {
        throw cleaned(error, signal, address);
      }
    });
  };
}
