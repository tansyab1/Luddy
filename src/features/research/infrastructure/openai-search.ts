/**
 * OpenAI's `web_search` tool in the Responses API. Shapes from
 * https://developers.openai.com/api/docs/guides/tools-web-search, read on 2026-12-24.
 */
import { z } from "zod";
import {
  messageParts,
  OPENAI_ADDRESS,
  openaiHeaders,
  type OutputItem,
  readOutput,
} from "@/features/providers/infrastructure/openai";
import {
  createProviderCall,
  type ProviderDeps,
} from "@/features/providers/infrastructure/provider-call";
import { parseAddress } from "@/shared/lib/address";
import { type Evidence, type EvidenceSource, EXCERPT_MAX_CHARS } from "../domain/evidence";
import { searchRequest } from "../domain/prompt";

const PROVIDER = "openai";
/** The most searches in one request. Each one costs money. */
const SEARCHES_MAX_COUNT = 2;

const searchCall = z.object({
  type: z.literal("web_search_call"),
  action: z.object({ type: z.literal("search"), sources: z.array(z.unknown()).nullish() }),
});
const pageSource = z.object({ type: z.literal("url"), url: z.string() });
const position = z.int().nonnegative();
const citation = z.object({
  type: z.literal("url_citation"),
  url: z.string(),
  title: z.string().nullish(),
  start_index: position,
  end_index: position,
});
type Citation = z.infer<typeof citation>;

const those = <T>(schema: z.ZodType<T>, list: readonly unknown[]): T[] =>
  list.flatMap((one) => {
    const { success, data } = schema.safeParse(one);
    return success ? [data] : [];
  });

/** OpenAI adds a mark of its own to the links in the text, but not to the list of sources. */
function sameAddress(url: string): string {
  const address = parseAddress(url);
  if (address?.searchParams.get("utm_source") === "openai") {
    address.searchParams.delete("utm_source");
  }
  return address?.href ?? url;
}

const ENDINGS = " \t\n([,;";
/** Fewer say nothing about a page: "Sources:", "and", "See also". */
const WORDS_MIN_COUNT = 3;
const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });

function hasEnoughWords(text: string): boolean {
  let count = 0;
  for (const { isWordLike } of segmenter.segment(text)) {
    if (isWordLike) count += 1;
    if (count === WORDS_MIN_COUNT) return true;
  }
  return false;
}

/** Without the brackets and commas that stand between two links. Empty: it says nothing. */
function wordsIn(text: string): string {
  const start = text.search(/[\p{L}\p{N}]/u);
  if (start < 0) return "";
  let end = text.length;
  while (ENDINGS.includes(text.charAt(end - 1))) end -= 1;
  const words = text.slice(start, end);
  return hasEnoughWords(words) ? words : "";
}

/** Between links to the same sentence: "([one]; [two])". */
const BETWEEN_LINKS = /^[ \t,;()[\]]*$/;

/**
 * Whether the place holds the link to this page. OpenAI does not say in which unit it counts, and an
 * emoji before a link is one or two. If it counts in another one than this text, no place is right.
 */
function isAtItsLink(text: string, { url, start_index, end_index }: Citation): boolean {
  const mark = text.slice(start_index, end_index);
  if (!/^[[(][^]*[\])]$/.test(mark)) return false;
  return !mark.includes("://") || mark.includes(parseAddress(url)?.host ?? url);
}

type Named = Readonly<{ title: string | null; excerpt: string }>;

/**
 * What the answer says right before the link to each page, by address. Only links that follow each
 * other directly share a sentence. Any other link without words of its own has none, so that its
 * page cannot carry a verdict that rests on another page. With one wrong place, no page of this text
 * gets words: they could be those about another page.
 */
function namedPages(text: string, annotations: readonly unknown[]): ReadonlyMap<string, Named> {
  const pages = new Map<string, Named>();
  const citations = those(citation, annotations).sort(
    (one, other) => one.start_index - other.start_index,
  );
  const isTrusted = citations.every((one) => isAtItsLink(text, one));
  let readTo = 0;
  let words = "";
  for (const { url, title, start_index, end_index } of citations) {
    if (!isTrusted || start_index < readTo) continue;
    const before = text.slice(readTo, start_index);
    const isSameSentence = readTo > 0 && BETWEEN_LINKS.test(before);
    if (!isSameSentence) words = wordsIn(before.slice(before.lastIndexOf("\n") + 1));
    readTo = end_index;
    const address = sameAddress(url);
    const { excerpt = "", title: earlier } = pages.get(address) ?? {};
    const isFull = excerpt.length > EXCERPT_MAX_CHARS;
    pages.set(address, {
      title: earlier ?? title ?? null,
      excerpt: isFull ? excerpt : `${excerpt} ${words}`.trim(),
    });
  }
  return pages;
}

/** The search says which pages there are. The message only adds words and titles to them. */
function evidenceOf(output: readonly OutputItem[]): Evidence {
  const calls = those(searchCall, output);
  const named = messageParts(output).map(({ text = "", annotations }) =>
    namedPages(text, Array.isArray(annotations) ? annotations : []),
  );
  const pages = calls
    .flatMap(({ action }) => those(pageSource, action.sources ?? []))
    .map(({ url }) => {
      const found = named.flatMap((one) => one.get(sameAddress(url)) ?? []);
      return {
        url,
        title: found[0]?.title ?? null,
        date: null,
        excerpt: found.map(({ excerpt }) => excerpt).join(" "),
      };
    });
  return { pages, searches: calls.length, summarisedBy: PROVIDER };
}

export function openaiSearch(deps: ProviderDeps): EvidenceSource {
  const call = createProviderCall(PROVIDER, deps);
  return {
    search: ({ claim }, context) =>
      call(
        {
          url: OPENAI_ADDRESS,
          method: "POST",
          headers: openaiHeaders,
          body: {
            model: context.model,
            ...searchRequest(claim),
            // OpenAI keeps answers by default (SR-20).
            store: false,
            stream: true,
            tools: [{ type: "web_search" }],
            // Without it the model may answer from memory.
            tool_choice: "required",
            max_tool_calls: SEARCHES_MAX_COUNT,
            include: ["web_search_call.action.sources"],
          },
          read: async (response) => evidenceOf(await readOutput(response)),
        },
        context,
      ),
  };
}
