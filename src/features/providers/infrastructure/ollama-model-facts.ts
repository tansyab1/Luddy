/**
 * What Ollama says about its models. Nothing of the user is in these questions. Shapes from
 * https://docs.ollama.com/api/tags and https://docs.ollama.com/api-reference/show-model-details,
 * and from `api/types.go` in Ollama's source, read on 2026-12-24.
 */
import { z } from "zod";
import { LOCAL_CONTEXT_TOKENS } from "@/shared/config/limits";
import { timeLimit } from "@/shared/config/time-limits";
import { isLoopback } from "@/shared/net/address-rules";
import type { GuardedResponse } from "@/shared/net/guarded-fetch";
import { parseAddress } from "@/shared/lib/address";
import { type ListedModel, type ModelFact, ollamaModelFact } from "../domain/destination";
import { COMMON_STATUSES, type ErrorRules, errorWords } from "../domain/errors";
import type { CallContext } from "../domain/provider";
import { createProviderCall, type ProviderDeps } from "./provider-call";

export const OLLAMA_RULES: ErrorRules = {
  // 403 can have several reasons. The adapter says when it is the origin.
  statuses: { ...COMMON_STATUSES, 403: { code: "E9", reason: "unexpected_status" } },
  openStatuses: { 400: ["E14"] },
  words: errorWords({ context_too_small: { code: "E14", reason: "text_too_long" } }),
  // Ollama sends a text and no code word.
  phrases: [[/context (?:length|size)/i, "context_too_small"]],
  // Nothing on the way to this computer can be offline. It is not running, or the address is wrong.
  network: { connection_failed: "E11", broken_stream: "E9" },
};

/** Also for paths below an address, for example behind a proxy. */
export const ollamaUrl = (baseUrl: string, path: string): string =>
  `${baseUrl.replace(/\/+$/, "")}${path}`;

const text = z.string().nullish();
const modelList = z.object({
  models: z.array(z.object({ name: z.string(), remote_host: text, remote_model: text })).nullable(),
});
const modelDetails = z.object({ model_info: z.record(z.string(), z.unknown()).nullish() });

const jsonOf = async (response: GuardedResponse): Promise<unknown> =>
  JSON.parse(await response.text());

function contextLengthOf(info: Readonly<Record<string, unknown>>): number | null {
  const own = info[`${String(info["general.architecture"])}.context_length`];
  return typeof own === "number" && own > 0 ? own : null;
}

type Question = Pick<CallContext, "model" | "baseUrl" | "signal" | "withKey">;

export function createOllamaFacts(deps: ProviderDeps, rules = OLLAMA_RULES) {
  const call = createProviderCall("ollama", deps, rules);
  return {
    /** `GET` carries no `Origin` header, so Ollama answers it even if it refuses Luddy's origin. */
    list: (context: Question): Promise<readonly ListedModel[]> =>
      call(
        {
          url: ollamaUrl(context.baseUrl, "/api/tags"),
          method: "GET",
          headers: () => ({}),
          isWithoutKey: true,
          read: async (response) =>
            (modelList.parse(await jsonOf(response)).models ?? []).map((one) => ({
              name: one.name,
              ...(one.remote_host && { remoteHost: one.remote_host }),
              ...(one.remote_model && { remoteModel: one.remote_model }),
            })),
        },
        context,
      ),

    /** How much text the model may get at once: Luddy's own limit, or the model's if it is smaller. */
    contextSize: (context: Question): Promise<number> =>
      call(
        {
          url: ollamaUrl(context.baseUrl, "/api/show"),
          method: "POST",
          headers: () => ({ "content-type": "application/json" }),
          isWithoutKey: true,
          body: { model: context.model },
          read: async (response) => {
            const { model_info } = modelDetails.parse(await jsonOf(response));
            return Math.min(LOCAL_CONTEXT_TOKENS, contextLengthOf(model_info ?? {}) ?? Infinity);
          },
        },
        context,
      ),
  };
}

export type ReadModelFact = (
  place: Readonly<{ model: string; baseUrl: string }>,
) => Promise<ModelFact>;

const noKey = () => Promise.reject(new Error("Ollama gets no key"));

/**
 * Where a model runs, asked fresh each time, for the destination line. "On this device" needs a yes
 * from Ollama itself. No answer, a late one or a wrong one means that nobody knows.
 */
export const createReadModelFact = (deps: ProviderDeps): ReadModelFact => {
  const { list } = createOllamaFacts(deps);
  return async ({ model, baseUrl }) => {
    const address = parseAddress(baseUrl);
    // The line for an Ollama on another computer promises nothing, so the list would change nothing.
    if (!address || !isLoopback(address)) return "unknown";
    const signal = AbortSignal.timeout(timeLimit("LOCAL_CHECK_TIMEOUT_MS"));
    const models = await list({ model, baseUrl, signal, withKey: noKey }).catch(() => null);
    return ollamaModelFact(model, models);
  };
};
