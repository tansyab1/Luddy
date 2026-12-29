/**
 * Anthropic's Messages API. Shapes from https://platform.claude.com/docs/en (streaming, structured
 * outputs, stop reasons, errors, rate limits), read on 2026-12-24.
 */
import { z } from "zod";
import type { GuardedResponse } from "@/shared/net/guarded-fetch";
import { FIXED_ORIGINS } from "../domain/addresses";
import {
  COMMON_STATUSES,
  type ErrorRules,
  errorWords,
  type Problem,
  providerFailure,
  wordProblem,
  wordsOfError,
} from "../domain/errors";
import type { ModelProvider } from "../domain/provider";
import { testWith } from "./connection-request";
import { readEvents } from "./events";
import { createProviderCall, type ProviderFactory } from "./provider-call";

const PROVIDER = "anthropic";
/** The address, the headers and the limit of every request. Search uses them too. */
export const ANTHROPIC_ADDRESS = `${FIXED_ORIGINS.anthropic}/v1/messages`;
const VERSION = "2026-10-21";
export const anthropicHeaders = (key: string) => ({
  "x-api-key": key,
  "anthropic-version": VERSION,
  // Without it, Anthropic refuses every request that carries an `Origin` header.
  "anthropic-dangerous-direct-browser-access": "true",
  "content-type": "application/json",
});
/** The field is required. It also counts the model's thinking, which is on by default. */
export const MAX_TOKENS = 16_000;

export const ANTHROPIC_RULES: ErrorRules = {
  statuses: COMMON_STATUSES,
  openStatuses: { 400: ["E3", "E14"], 401: ["E8"], 429: ["E3"] },
  words: errorWords({
    authentication_error: { code: "E1", reason: "invalid_key" },
    permission_error: { code: "E1", reason: "no_permission" },
    not_found_error: { code: "E2", reason: "unknown_model" },
    billing_error: { code: "E3", reason: "no_credit" },
    enforced_spend_limit_reached: { code: "E3", reason: "spend_limit" },
    contract_spend_limit_reached: { code: "E3", reason: "spend_limit" },
    own_spend_limit: { code: "E3", reason: "spend_limit" },
    api_error: { code: "E6", reason: "server_error" },
    timeout_error: { code: "E6", reason: "server_error" },
    overloaded_error: { code: "E6", reason: "overloaded" },
    rate_limit_error: { code: "E7", reason: "rate_limit" },
    browser_refused: { code: "E8", reason: "browser_refused" },
    prompt_too_long: { code: "E14", reason: "text_too_long" },
  }),
  phrases: [
    [/^CORS requests are not allowed/i, "browser_refused"],
    [/^You have reached your specified (?:workspace )?API usage limits/i, "own_spend_limit"],
    [/prompt is too long|exceeds? the context (?:window|limit)/i, "prompt_too_long"],
  ],
};

const anyEvent = z.object({ type: z.string() });
const usedEvent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("content_block_delta"),
    delta: z.object({ type: z.string(), text: z.string().optional() }),
  }),
  z.object({
    type: z.literal("message_delta"),
    delta: z.object({ stop_reason: z.string().nullish() }),
  }),
  z.object({ type: z.literal("message_stop") }),
  z.object({ type: z.literal("error"), error: z.unknown() }),
]);
const USED_TYPES: ReadonlySet<string> = new Set(
  usedEvent.options.map(({ shape }) => shape.type.value),
);

const fail = (problem: Problem) => providerFailure(PROVIDER, problem);

type Answer = Readonly<{ text: string; stopReason: string | null }>;

async function readMessage(response: GuardedResponse): Promise<Answer> {
  let answer: Answer = { text: "", stopReason: null };
  for await (const data of readEvents(response)) {
    // New kinds of events may come at any time and are no error.
    if (!USED_TYPES.has(anyEvent.parse(data).type)) continue;
    const event = usedEvent.parse(data);
    if (event.type === "message_stop") break;
    if (event.type === "error")
      throw fail(wordProblem(wordsOfError(event.error, ANTHROPIC_RULES), ANTHROPIC_RULES));
    if (event.type === "message_delta") {
      answer = { ...answer, stopReason: event.delta.stop_reason ?? answer.stopReason };
    } else if (event.delta.type === "text_delta") {
      answer = { ...answer, text: answer.text + (event.delta.text ?? "") };
    }
  }
  return answer;
}

/** Fails unless the model has ended its answer itself. */
export function checkEnd(stopReason: string | null): void {
  if (stopReason === "refusal") throw fail({ code: "E10", reason: "refused" });
  // Every other reason, also one that does not exist yet, means that the answer is not whole.
  if (stopReason !== "end_turn") throw fail({ code: "E9", reason: "cut_off" });
}

function textOf({ text, stopReason }: Answer): string {
  checkEnd(stopReason);
  if (text === "") throw fail({ code: "E9", reason: "empty_answer" });
  return text;
}

export const anthropic: ProviderFactory = (deps): ModelProvider => {
  const call = createProviderCall(PROVIDER, deps, ANTHROPIC_RULES);

  const generate: ModelProvider["generate"] = async ({ instructions, input, answer }, context) => {
    const text = await call(
      {
        url: ANTHROPIC_ADDRESS,
        method: "POST",
        headers: anthropicHeaders,
        body: {
          model: context.model,
          max_tokens: MAX_TOKENS,
          system: instructions,
          messages: [{ role: "user", content: input }],
          stream: true,
          output_config: { format: { type: "json_schema", schema: answer.schema } },
        },
        read: async (response) => textOf(await readMessage(response)),
      },
      context,
    );
    return { text, stopReason: "complete" };
  };

  return {
    capabilities: { nativeSearch: true, jsonMode: "schema" },
    generate,
    test: testWith(PROVIDER, generate),
  };
};
