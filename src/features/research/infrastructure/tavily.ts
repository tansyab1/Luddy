/**
 * Tavily's search API. Shapes from https://docs.tavily.com/documentation/api-reference, read on
 * 2026-12-24. It has only run against made-up answers.
 */
import { z } from "zod";
import type { ErrorRules } from "@/features/providers/domain/errors";
import { createProviderCall } from "@/features/providers/infrastructure/provider-call";
import { SEARCH_QUERY_MAX_CHARS, SOURCES_PER_CLAIM_MAX_COUNT } from "@/shared/config/limits";
import { tavilyDataNotice, tavilyLabel } from "@/shared/i18n/en/tavily";
import { cutAt } from "@/shared/lib/text-budget";
import type { SearchService } from "./search-services";

const ORIGIN = "https://api.tavily.com";

/** The status says enough. 432 is the limit of the key or the plan, 433 the one of pay-as-you-go. */
const RULES: ErrorRules = {
  statuses: {
    401: { code: "E1", reason: "invalid_key" },
    429: { code: "E7", reason: "rate_limit" },
    432: { code: "E3", reason: "usage_limit" },
    433: { code: "E3", reason: "spend_limit" },
  },
  openStatuses: {},
  words: new Map(),
};

/** In a function, so that the bundler can leave it out with the rest of this file. */
function createAnswer() {
  const word = z.string().nullish();
  const result = z.object({ url: z.string(), title: word, content: word, published_date: word });
  return z.object({ results: z.array(result) });
}

const headers = (key: string) => ({
  authorization: `Bearer ${key}`,
  "content-type": "application/json",
});

export const tavily: SearchService = {
  id: "tavily",
  label: tavilyLabel,
  origin: ORIGIN,
  pricingUrl: "https://docs.tavily.com/documentation/api-credits",
  dataNotice: tavilyDataNotice,
  create: (deps) => {
    const call = createProviderCall("tavily", deps, RULES);
    const answer = createAnswer();
    return {
      search: ({ query }, context) =>
        call(
          {
            url: `${ORIGIN}/search`,
            method: "POST",
            headers,
            body: {
              query: cutAt(query, SEARCH_QUERY_MAX_CHARS),
              search_depth: "basic",
              max_results: SOURCES_PER_CLAIM_MAX_COUNT,
              include_answer: false,
            },
            read: async (response) => {
              const { results } = answer.parse(JSON.parse(await response.text()));
              const pages = results.map(({ url, title, content, published_date }) => ({
                url,
                title: title ?? null,
                date: published_date ?? null,
                excerpt: content ?? "",
              }));
              return { pages, searches: 1 };
            },
          },
          context,
        ),
      test: (context) =>
        call(
          {
            url: `${ORIGIN}/usage`,
            method: "GET",
            headers,
            // The status has shown that the key works. The body is read to its end, not used.
            read: async (response) => void (await response.text()),
          },
          context,
        ),
    };
  },
};
