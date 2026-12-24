/**
 * OpenAI's Responses API. Shapes from https://developers.openai.com/api/reference (streaming events
 * of `responses`), read on 2026-12-23.
 */
import { z } from "zod";
import type { GuardedResponse } from "@/shared/net/guarded-fetch";
import { NetworkFailure } from "@/shared/net/network-failure";
import { type Problem, providerFailure, wordProblem } from "../domain/errors";
import type {
  CallContext,
  GenerateRequest,
  GenerateResult,
  ModelProvider,
} from "../domain/provider";
import { testWith } from "./connection-request";
import { readEvents } from "./events";
import { createProviderCall, type ProviderFactory } from "./provider-call";

const PROVIDER = "openai";
/** The address and the headers of every request. Search uses them too. */
export const OPENAI_ADDRESS = "https://api.openai.com/v1/responses";
export const openaiHeaders = (key: string) => ({
  authorization: `Bearer ${key}`,
  "content-type": "application/json",
});

const word = z.string().nullish();
/** Fields that are not named here stay, because the search reads some of them. */
const part = z.looseObject({ type: z.string(), text: z.string().optional() });
const item = z.looseObject({ type: z.string(), phase: word, content: z.array(part).optional() });
export type OutputItem = Readonly<z.infer<typeof item>>;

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

/** Reads up to the event that ends the answer. Parts of the text on the way are not used. */
async function readLastEvent(response: GuardedResponse): Promise<LastEvent> {
  for await (const event of readEvents(response)) {
    if (LAST_TYPES.has(anyEvent.parse(event).type)) return lastEvent.parse(event);
  }
  throw new NetworkFailure("incomplete");
}

/** Everything in an answer that ended well: the message, and the searches before it. */
export async function readOutput(response: GuardedResponse): Promise<readonly OutputItem[]> {
  const event = await readLastEvent(response);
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
  return event.response.output;
}

/** The parts of the message. A refusal is no answer. */
export function messageParts(output: readonly OutputItem[]) {
  // A model may write remarks before its answer. They are marked, and are not part of it.
  const parts = output
    .filter(({ type, phase }) => type === "message" && phase !== "commentary")
    .flatMap(({ content = [] }) => content);
  if (parts.some(({ type }) => type === "refusal")) throw fail({ code: "E10", reason: "refused" });
  return parts;
}

function textOf(output: readonly OutputItem[]): string {
  const text = messageParts(output)
    .map((one) => one.text ?? "")
    .join("");
  if (text === "") throw fail({ code: "E9", reason: "empty_answer" });
  return text;
}

export const openai: ProviderFactory = (deps): ModelProvider => {
  const call = createProviderCall(PROVIDER, deps);

  const generate = async (
    { instructions, input, answer }: GenerateRequest,
    context: CallContext,
  ): Promise<GenerateResult> => {
    const text = await call(
      {
        url: OPENAI_ADDRESS,
        method: "POST",
        headers: openaiHeaders,
        body: {
          model: context.model,
          instructions,
          input,
          // OpenAI keeps answers by default (SR-20).
          store: false,
          stream: true,
          text: { format: { type: "json_schema", strict: true, ...answer } },
        },
        read: async (response) => textOf(await readOutput(response)),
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
