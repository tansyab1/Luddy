/**
 * Any server with OpenAI's older interface, chat completions. Shapes from
 * https://developers.openai.com/api/reference (chat completions), read on 2026-12-24. Servers copy
 * it more or less completely, so this sends the smallest set of fields.
 */
import { z } from "zod";
import { ANSWER_RESERVE_TOKENS } from "@/shared/config/limits";
import { isLoopback } from "@/shared/net/address-rules";
import type { GuardedResponse } from "@/shared/net/guarded-fetch";
import {
  OPENAI_RULES,
  type Problem,
  providerFailure,
  wordProblem,
  wordsOfError,
} from "../domain/errors";
import type { CallContext, GenerateRequest, ModelProvider } from "../domain/provider";
import { testWith } from "./connection-request";
import { readEvents } from "./events";
import { isOllama } from "./ollama-probe";
import { instructionsWithShape, withoutCodeBlock } from "./prompt-format";
import { createProviderCall, type ProviderFactory } from "./provider-call";

const PROVIDER = "compatible";

const fail = (problem: Problem) => providerFailure(PROVIDER, problem);

const text = z.string().nullish();
const chunk = z.union([
  z.object({
    error: z.union([z.string(), z.looseObject({})]).transform((error): unknown => error),
  }),
  z.object({
    choices: z.array(
      z.object({
        delta: z.object({ content: text, refusal: text }).nullish(),
        finish_reason: text,
      }),
    ),
  }),
]);

/** A map, because the server picks the word, and an object also has "constructor". */
const ENDINGS: ReadonlyMap<string, Problem | null> = new Map([
  ["stop", null],
  ["content_filter", { code: "E10", reason: "filtered" }],
]);

/** Reads up to the reason why the model stopped. Not every server sends the sign after it. */
async function readChat(response: GuardedResponse): Promise<string> {
  let answer = "";
  for await (const data of readEvents(response)) {
    const event = chunk.parse(data);
    if ("error" in event) throw fail(wordProblem(wordsOfError(event.error, OPENAI_RULES)));
    const [choice] = event.choices;
    if (choice?.delta?.refusal) throw fail({ code: "E10", reason: "refused" });
    answer += choice?.delta?.content ?? "";
    if (!choice?.finish_reason) continue;
    const problem = ENDINGS.get(choice.finish_reason);
    if (problem !== null) throw fail(problem ?? { code: "E9", reason: "cut_off" });
    break;
  }
  if (answer === "") throw fail({ code: "E9", reason: "empty_answer" });
  return answer;
}

function chatUrl(baseUrl: string): string {
  const { origin, pathname, search } = new URL(baseUrl);
  return `${origin}${pathname.replace(/\/+$/, "")}/chat/completions${search}`;
}

function bodyFor(request: GenerateRequest, { model, jsonMode }: CallContext) {
  const { name, schema } = request.answer;
  const isSchema = jsonMode === "schema";
  return {
    model,
    messages: [
      { role: "system", content: isSchema ? request.instructions : instructionsWithShape(request) },
      { role: "user", content: request.input },
    ],
    stream: true,
    max_tokens: ANSWER_RESERVE_TOKENS,
    ...(isSchema && {
      response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
    }),
    ...(jsonMode === "object" && { response_format: { type: "json_object" } }),
  };
}

export const compatible: ProviderFactory = (deps): ModelProvider => {
  const call = createProviderCall(PROVIDER, deps);

  /** Before the key is lent and before any text is used. */
  const refuseOllama = async (address: URL, signal: AbortSignal): Promise<void> => {
    if (isLoopback(address) && (await isOllama(deps.fetch, address.origin, signal))) {
      throw fail({ code: "E9", reason: "is_ollama" });
    }
  };

  const generate: ModelProvider["generate"] = async (request, context) => {
    const answer = await call(
      {
        url: chatUrl(context.baseUrl),
        method: "POST",
        // The key is optional here.
        headers: (key) => ({
          ...(key !== "" && { authorization: `Bearer ${key}` }),
          "content-type": "application/json",
        }),
        checkFirst: refuseOllama,
        body: bodyFor(request, context),
        read: readChat,
      },
      context,
    );
    const isPlain = context.jsonMode !== "schema";
    return { text: isPlain ? withoutCodeBlock(answer) : answer, stopReason: "complete" };
  };

  return {
    capabilities: { nativeSearch: false, jsonMode: "schema" },
    jsonModesToTry: ["schema", "object", "prompt"],
    generate,
    test: testWith(PROVIDER, generate),
  };
};
