/**
 * Ollama's own API on the user's computer. Shapes from https://docs.ollama.com/api (chat, errors)
 * and `api/types.go` in Ollama's source, read on 2026-12-24. It never gets a key.
 */
import { z } from "zod";
import { AppFailure } from "@/shared/messaging/errors";
import { isLoopback } from "@/shared/net/address-rules";
import type { GuardedResponse } from "@/shared/net/guarded-fetch";
import { readNdjson } from "@/shared/net/streams";
import { parseAddress } from "@/shared/lib/address";
import { type ModelFact, ollamaModelFact } from "../domain/destination";
import {
  type ErrorRules,
  type Problem,
  providerFailure,
  wordProblem,
  wordsOfError,
} from "../domain/errors";
import type { CallContext, GenerateRequest, ModelInfo, ModelProvider } from "../domain/provider";
import { testWith } from "./connection-request";
import { createOllamaFacts, OLLAMA_RULES, ollamaUrl } from "./ollama-model-facts";
import { instructionsWithShape, withoutCodeBlock } from "./prompt-format";
import { createProviderCall, type ProviderDeps } from "./provider-call";

const PROVIDER = "ollama";

const ORIGIN_BLOCKED: Problem = { code: "E12", reason: "origin_blocked" };

/**
 * The list of models was just read, so Ollama answers `GET`. If it refuses a `POST`, which carries
 * Luddy's origin, it is the origin that it refuses. For a cloud model the cloud can be the reason.
 */
const rulesFor = (fact: ModelFact): ErrorRules =>
  fact === "cloud"
    ? OLLAMA_RULES
    : { ...OLLAMA_RULES, statuses: { ...OLLAMA_RULES.statuses, 403: ORIGIN_BLOCKED } };

const fail = (problem: Problem) => providerFailure(PROVIDER, problem);

const line = z.union([
  z.object({ error: z.string() }),
  z.object({
    message: z.object({ content: z.string().nullish() }).optional(),
    done: z.boolean().optional(),
    done_reason: z.string().nullish(),
  }),
]);

async function readChat(response: GuardedResponse): Promise<string> {
  let text = "";
  for await (const value of readNdjson(response.chunks(), () => false)) {
    const part = line.parse(value);
    if ("error" in part) {
      throw fail(wordProblem(wordsOfError(part.error, OLLAMA_RULES), OLLAMA_RULES));
    }
    text += part.message?.content ?? "";
    if (!part.done) continue;
    // Older versions give no reason.
    if ((part.done_reason ?? "stop") !== "stop") throw fail({ code: "E9", reason: "cut_off" });
    break;
  }
  if (text === "") throw fail({ code: "E9", reason: "empty_answer" });
  return text;
}

/** The line that the user saw must still be true at the last moment before text is sent. */
function refuseOtherPlace(fact: ModelFact, { baseUrl, modelFact }: CallContext): void {
  const address = parseAddress(baseUrl);
  if (address && isLoopback(address) && fact !== modelFact) {
    throw new AppFailure({ code: "policy", reason: "destination_changed" });
  }
}

/** Cloud models cannot be told a schema. */
function bodyFor(request: GenerateRequest, model: string, fact: ModelFact, contextSize: number) {
  const isCloud = fact === "cloud";
  return {
    model,
    messages: [
      { role: "system", content: isCloud ? instructionsWithShape(request) : request.instructions },
      { role: "user", content: request.input },
    ],
    stream: true,
    ...(!isCloud && { format: request.answer.schema }),
    options: { num_ctx: contextSize },
    // Ollama must say that a text is too long. By default it drops the beginning (SR-28).
    truncate: false,
    shift: false,
  };
}

export const ollama = (
  deps: ProviderDeps,
): ModelProvider & Required<Pick<ModelProvider, "listModels">> => {
  const generate: ModelProvider["generate"] = async (request, context) => {
    const fact = ollamaModelFact(context.model, await createOllamaFacts(deps).list(context));
    refuseOtherPlace(fact, context);
    const rules = rulesFor(fact);
    const contextSize = await createOllamaFacts(deps, rules).contextSize(context);
    const text = await createProviderCall(
      PROVIDER,
      deps,
      rules,
    )(
      {
        url: ollamaUrl(context.baseUrl, "/api/chat"),
        method: "POST",
        headers: () => ({ "content-type": "application/json" }),
        isWithoutKey: true,
        body: bodyFor(request, context.model, fact, contextSize),
        read: readChat,
      },
      context,
    );
    return { text: fact === "cloud" ? withoutCodeBlock(text) : text, stopReason: "complete" };
  };

  const listModels = async (context: CallContext): Promise<readonly ModelInfo[]> => {
    const models = await createOllamaFacts(deps).list(context);
    return models
      .filter(({ name }) => name !== "")
      .map(({ name }) => ({
        name,
        runs: ollamaModelFact(name, models) === "cloud" ? "cloud" : "local",
      }));
  };
  const test = testWith(PROVIDER, generate);

  return {
    capabilities: { nativeSearch: false, jsonMode: "schema" },
    generate,
    listModels,
    test: async (context) => {
      await test(context);
      return { models: await listModels(context) };
    },
  };
};
