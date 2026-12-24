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
/** Without the brackets and commas that stand between two links. Empty: there are no words. */
function wordsIn(text: string): string {
  const start = text.search(/[\p{L}\p{N}]/u);
  if (start < 0) return "";
  let end = text.length;
  while (ENDINGS.includes(text.charAt(end - 1))) end -= 1;
  return text.slice(start, end);
}

type Named = Readonly<{ title: string | null; excerpt: string }>;

/** What the answer says right before the link to each page, by address. */
function namedPages(text: string, annotations: readonly unknown[]): ReadonlyMap<string, Named> {
  const pages = new Map<string, Named>();
  let readTo = 0;
  let words = "";
  const inOrder = (one: Citation, other: Citation) => one.start_index - other.start_index;
  for (const { url, title, start_index, end_index } of those(citation, annotations).sort(inOrder)) {
    if (end_index > text.length || start_index < readTo) continue;
    const before = text.slice(readTo, start_index);
    // Several links in a row belong to the same words.
    words = wordsIn(before.slice(before.lastIndexOf("\n") + 1)) || words;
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
  return { pages, searches: calls.length };
}

export function openaiSearch(deps: ProviderDeps): EvidenceSource {
  const call = createProviderCall("openai", deps);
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
            include: ["web_search_call.action.sources"],
          },
          read: async (response) => evidenceOf(await readOutput(response)),
        },
        context,
      ),
  };
}
