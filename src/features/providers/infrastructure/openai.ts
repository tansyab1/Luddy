/**
 * OpenAI's Responses API. Shapes from https://developers.openai.com/api/reference (streaming events
 * of `responses`), read on 2026-12-23.
 */
import { z } from "zod";
import type { GuardedResponse } from "@/shared/net/guarded-fetch";
import { NetworkFailure } from "@/shared/net/network-failure";
import { readSse } from "@/shared/net/streams";
import { type Problem, providerFailure, wordProblem } from "../domain/errors";
import {
  answerFormat,
  type CallContext,
  type GenerateRequest,
  type GenerateResult,
  type ModelProvider,
  readAnswer,
} from "../domain/provider";
import { createProviderCall, type ProviderFactory } from "./provider-call";

const PROVIDER = "openai";
const ADDRESS = "https://api.openai.com/v1/responses";

const word = z.string().nullish();
const part = z.object({ type: z.string(), text: z.string().optional() });
const item = z.object({ type: z.string(), phase: word, content: z.array(part).optional() });

/** The four events that can end an answer. New fields are no error. */
const lastEvent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("response.completed"),
    response: z.object({ output: z.array(item) }),
  }),
  z.object({
    type: z.literal("response.incomplete"),
    response: z.object({ incomplete_details: z.object({ reason: word }).nullish() }),
  }),
  z.object({
    type: z.literal("response.failed"),
    response: z.object({ error: z.object({ code: word }).nullish() }),
  }),
  z.object({ type: z.literal("error"), code: word }),
]);
type LastEvent = z.infer<typeof lastEvent>;
const LAST_TYPES: ReadonlySet<string> = new Set(
  lastEvent.options.map(({ shape }) => shape.type.value),
);

const anyEvent = z.object({ type: z.string() });

const fail = (problem: Problem) => providerFailure(PROVIDER, problem);

function parseEvent(data: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    // The error quotes the text.
    throw new NetworkFailure("malformed");
  }
}

/** Reads up to the event that ends the answer. Parts of the text on the way are not used. */
async function readLastEvent(response: GuardedResponse): Promise<LastEvent> {
  for await (const { data } of readSse(response.chunks(), () => false)) {
    const event = parseEvent(data);
    if (LAST_TYPES.has(anyEvent.parse(event).type)) return lastEvent.parse(event);
  }
  throw new NetworkFailure("incomplete");
}

function textOf(event: LastEvent): string {
  if (event.type === "error") throw fail(wordProblem([event.code ?? ""]));
  if (event.type === "response.failed") {
    throw fail(wordProblem([event.response.error?.code ?? ""]));
  }
  if (event.type === "response.incomplete") {
    const isFiltered = event.response.incomplete_details?.reason === "content_filter";
    throw fail(
      isFiltered ? { code: "E10", reason: "filtered" } : { code: "E9", reason: "cut_off" },
    );
  }
  // A model may write remarks before its answer. They are marked, and are not part of it.
  const parts = event.response.output
    .filter(({ type, phase }) => type === "message" && phase !== "commentary")
    .flatMap(({ content = [] }) => content);
  if (parts.some(({ type }) => type === "refusal")) throw fail({ code: "E10", reason: "refused" });
  const text = parts.map((one) => one.text ?? "").join("");
  if (text === "") throw fail({ code: "E9", reason: "empty_answer" });
  return text;
}

const testAnswer = z.strictObject({ ok: z.boolean() });
const TEST_REQUEST: GenerateRequest = {
  instructions: "This is a connection test. Answer with ok set to true.",
  input: "Test",
  answer: answerFormat("connection_test", testAnswer),
};

export const openai: ProviderFactory = (deps): ModelProvider => {
  const call = createProviderCall(PROVIDER, deps);

  const generate = async (
    { instructions, input, answer }: GenerateRequest,
    context: CallContext,
  ): Promise<GenerateResult> => {
    const text = await call(
      {
        url: ADDRESS,
        method: "POST",
        headers: (key) => ({
          authorization: `Bearer ${key}`,
          "content-type": "application/json",
        }),
        body: {
          model: context.model,
          instructions,
          input,
          // OpenAI keeps answers by default (SR-20).
          store: false,
          stream: true,
          text: { format: { type: "json_schema", strict: true, ...answer } },
        },
        read: async (response) => textOf(await readLastEvent(response)),
      },
      context,
    );
    return { text, stopReason: "complete" };
  };

  return {
    capabilities: { nativeSearch: true, jsonMode: "schema" },
    generate,
    test: async (context) => {
      const { text } = await generate(TEST_REQUEST, context);
      readAnswer(PROVIDER, text, testAnswer);
      return {};
    },
  };
};
