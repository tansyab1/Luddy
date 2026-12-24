/**
 * Anthropic's `web_search_20250305` tool in the Messages API. Shapes from
 * https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool, read on 2026-12-24.
 */
import { z } from "zod";
import {
  errorWords,
  providerFailure,
  wordProblem,
  wordsOfError,
} from "@/features/providers/domain/errors";
import {
  ANTHROPIC_ADDRESS,
  ANTHROPIC_RULES,
  anthropicHeaders,
  checkEnd,
  MAX_TOKENS,
} from "@/features/providers/infrastructure/anthropic";
import { readEvents } from "@/features/providers/infrastructure/events";
import {
  createProviderCall,
  type ProviderDeps,
} from "@/features/providers/infrastructure/provider-call";
import type { GuardedResponse } from "@/shared/net/guarded-fetch";
import { type Evidence, type EvidenceSource, EXCERPT_MAX_CHARS } from "../domain/evidence";
import { searchRequest } from "../domain/prompt";

const PROVIDER = "anthropic";
/** The most searches in one request. Each one costs money. */
const SEARCHES_MAX_COUNT = 2;

const word = z.string().nullish();
const result = z.object({
  type: z.literal("web_search_result"),
  url: z.string(),
  title: word,
  page_age: word,
});
const results = z.object({
  type: z.literal("web_search_tool_result"),
  content: z.union([z.array(result), z.object({ error_code: z.string() })]),
});
const quote = z.object({
  type: z.literal("citations_delta"),
  citation: z.object({ url: z.string(), cited_text: z.string() }),
});
const count = z.int().nonnegative().optional().catch(undefined);
const event = z.discriminatedUnion("type", [
  z.object({ type: z.literal("content_block_start"), content_block: z.unknown() }),
  z.object({ type: z.literal("content_block_delta"), delta: z.unknown() }),
  z.object({
    type: z.literal("message_delta"),
    delta: z.object({ stop_reason: word }),
    usage: z
      .object({ server_tool_use: z.object({ web_search_requests: count }).nullish() })
      .nullish(),
  }),
  z.object({ type: z.literal("message_stop") }),
  z.object({ type: z.literal("error"), error: z.unknown() }),
]);

/** A search can fail inside an answer with a good status. */
const SEARCH_ERRORS = errorWords({
  too_many_requests: { code: "E7", reason: "rate_limit" },
  unavailable: { code: "E6", reason: "search_unavailable" },
});

type Used = Exclude<z.infer<typeof event>, { type: "message_stop" | "error" }>;

/** Every event of the answer that can matter here. */
async function readUsed(response: GuardedResponse): Promise<readonly Used[]> {
  const used: Used[] = [];
  for await (const data of readEvents(response)) {
    const { success, data: one } = event.safeParse(data);
    // New kinds of events may come at any time and are no error.
    if (!success) continue;
    if (one.type === "message_stop") break;
    if (one.type === "error") {
      const words = wordsOfError(one.error, ANTHROPIC_RULES);
      throw providerFailure(PROVIDER, wordProblem(words, ANTHROPIC_RULES));
    }
    used.push(one);
  }
  return used;
}

/** The results of each search, or why it failed. */
function outcomesOf(events: readonly Used[]) {
  const isResult = (block: unknown) =>
    (block as { type?: unknown } | null)?.type === "web_search_tool_result";
  return events
    .flatMap((one) => (one.type === "content_block_start" ? [one.content_block] : []))
    .filter(isResult)
    .map((block) => results.parse(block).content);
}

/** The quoted words of each page, by address. */
function quotesOf(events: readonly Used[]): ReadonlyMap<string, string> {
  const quotes = new Map<string, string>();
  for (const one of events) {
    const { data } = quote.safeParse(one.type === "content_block_delta" ? one.delta : null);
    if (!data) continue;
    const { url, cited_text } = data.citation;
    const earlier = quotes.get(url) ?? "";
    if (earlier.length <= EXCERPT_MAX_CHARS) quotes.set(url, `${earlier} ${cited_text}`.trim());
  }
  return quotes;
}

/**
 * The pages come from the results alone. A quote only adds words to a page that is in them.
 *
 * `pause_turn`: Anthropic has stopped a long turn and waits for another request to go on. That would
 * be one more than the notice promises (RS-17), so what was found until then has to do.
 */
function evidenceOf(events: readonly Used[]): Evidence {
  const ends = events.flatMap((one) => (one.type === "message_delta" ? [one] : []));
  const reason = ends.at(-1)?.delta.stop_reason ?? null;
  const outcomes = outcomesOf(events);
  const lists = outcomes.flatMap((one) => (Array.isArray(one) ? [one] : []));
  if (reason !== "pause_turn" || lists.length === 0) checkEnd(reason);
  const [failure] = outcomes.flatMap((one) => (Array.isArray(one) ? [] : [one.error_code]));
  if (lists.length === 0 && failure !== undefined) {
    const problem = SEARCH_ERRORS.get(failure);
    throw providerFailure(PROVIDER, problem ?? { code: "E9", reason: "search_failed" });
  }
  const quotes = quotesOf(events);
  const pages = lists.flat().map(({ url, title, page_age }) => ({
    url,
    title: title ?? null,
    date: page_age ?? null,
    excerpt: quotes.get(url) ?? "",
  }));
  const searches = ends.at(-1)?.usage?.server_tool_use?.web_search_requests ?? null;
  return { pages, searches, summarisedBy: null };
}

export function anthropicSearch(deps: ProviderDeps): EvidenceSource {
  const call = createProviderCall(PROVIDER, deps, ANTHROPIC_RULES);
  return {
    search: ({ claim }, context) => {
      const { instructions, input } = searchRequest(claim);
      return call(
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
            tools: [
              { type: "web_search_20250305", name: "web_search", max_uses: SEARCHES_MAX_COUNT },
            ],
          },
          read: async (response) => evidenceOf(await readUsed(response)),
        },
        context,
      );
    },
  };
}
