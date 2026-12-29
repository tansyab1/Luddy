/**
 * Gemini's Interactions API. Shapes from https://ai.google.dev/gemini-api/docs (interactions,
 * streaming, structured output, API errors), read on 2026-12-24. Not part of a build without Gemini.
 */
import { z } from "zod";
import type { GuardedResponse } from "@/shared/net/guarded-fetch";
import { GEMINI_ORIGIN } from "../domain/addresses";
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

const PROVIDER = "gemini";
const BLOCKED: Problem = { code: "E10", reason: "blocked" };
const SERVER_ERROR: Problem = { code: "E6", reason: "server_error" };
const RATE_LIMIT: Problem = { code: "E7", reason: "rate_limit" };

const RULES: ErrorRules = {
  statuses: COMMON_STATUSES,
  openStatuses: { 400: ["E1", "E10", "E14"], 403: ["E10"] },
  words: errorWords({
    authentication: { code: "E1", reason: "invalid_key" },
    permission_denied: { code: "E1", reason: "no_permission" },
    bad_key: { code: "E1", reason: "invalid_key" },
    not_found: { code: "E2", reason: "unknown_model" },
    model_not_found: { code: "E2", reason: "unknown_model" },
    payment_required: { code: "E3", reason: "no_credit" },
    api_error: SERVER_ERROR,
    service_unavailable: SERVER_ERROR,
    deadline_exceeded: SERVER_ERROR,
    rate_limit_exceeded: RATE_LIMIT,
    quota_exceeded: RATE_LIMIT,
    too_many_requests: RATE_LIMIT,
    safety: BLOCKED,
    recitation: BLOCKED,
    language: BLOCKED,
    prohibited_content: BLOCKED,
    spii: BLOCKED,
    blocklist: BLOCKED,
    content_blocked: BLOCKED,
    too_many_tokens: { code: "E14", reason: "text_too_long" },
  }),
  phrases: [
    [/\bAPI key\b/i, "bad_key"],
    // Google documents no wording for this. An error that is not recognised stays E9.
    [/\btoken (?:count|limit)\b|\btoo many tokens\b|\bprompt is too long\b/i, "too_many_tokens"],
  ],
};

/** The schemas are made on first use: at the top level they would stay in builds without Gemini. */
const createEvents = () => {
  const usedEvent = z.discriminatedUnion("event_type", [
    z.object({
      event_type: z.literal("step.start"),
      index: z.number(),
      step: z.object({ type: z.string() }),
    }),
    z.object({
      event_type: z.literal("step.delta"),
      index: z.number(),
      delta: z.object({ type: z.string(), text: z.string().optional() }),
    }),
    z.object({
      event_type: z.literal("interaction.completed"),
      interaction: z.object({ status: z.string() }),
    }),
    z.object({ event_type: z.literal("error"), error: z.unknown() }),
  ]);
  return {
    anyEvent: z.object({ event_type: z.string() }),
    usedEvent,
    usedTypes: new Set<string>(usedEvent.options.map(({ shape }) => shape.event_type.value)),
  };
};

const fail = (problem: Problem) => providerFailure(PROVIDER, problem);

/** The text of the steps that are the model's output. What it thought before is not part of it. */
async function readText(response: GuardedResponse): Promise<string> {
  const { anyEvent, usedEvent, usedTypes } = createEvents();
  let text = "";
  let outputs: readonly number[] = [];
  for await (const data of readEvents(response)) {
    if (!usedTypes.has(anyEvent.parse(data).event_type)) continue;
    const event = usedEvent.parse(data);
    if (event.event_type === "error") {
      throw fail(wordProblem(wordsOfError(event.error, RULES), RULES));
    }
    if (event.event_type === "interaction.completed") {
      if (event.interaction.status !== "completed") throw fail({ code: "E9", reason: "cut_off" });
      break;
    }
    if (event.event_type === "step.start") {
      if (event.step.type === "model_output") outputs = [...outputs, event.index];
    } else if (event.delta.type === "text" && outputs.includes(event.index)) {
      text += event.delta.text ?? "";
    }
  }
  if (text === "") throw fail({ code: "E9", reason: "empty_answer" });
  return text;
}

export const gemini: ProviderFactory = (deps): ModelProvider => {
  const call = createProviderCall(PROVIDER, deps, RULES);

  const generate: ModelProvider["generate"] = async ({ instructions, input, answer }, context) => {
    const text = await call(
      {
        url: `${GEMINI_ORIGIN}/v1beta/interactions`,
        method: "POST",
        headers: (key) => ({ "x-goog-api-key": key, "content-type": "application/json" }),
        body: {
          model: context.model,
          system_instruction: instructions,
          input,
          // Google keeps interactions by default (SR-20).
          store: false,
          stream: true,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: answer.schema,
          },
        },
        read: readText,
      },
      context,
    );
    return { text, stopReason: "complete" };
  };

  return {
    // Google's own search is not offered: its terms do not fit how Luddy shows results (PRD Q2).
    capabilities: { nativeSearch: false, jsonMode: "schema" },
    generate,
    test: testWith(PROVIDER, generate),
  };
};
