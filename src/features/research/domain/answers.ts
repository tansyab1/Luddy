/** What a model must answer in research, and what of it may be shown. */
import { z } from "zod";
import { ANSWER_TEXT_MAX_CHARS } from "@/features/drafting/domain/answers";
import { addressesIn } from "@/features/drafting/domain/text";
import { CLAIMS_MAX_COUNT, SEARCH_QUERY_MAX_CHARS } from "@/shared/config/limits";
import { cutAt } from "@/shared/lib/text-budget";
import { jobEvent } from "@/shared/messaging/contracts";
import { cleanLine, cleanQuery, cleanText } from "./text";

export type FoundClaim = Readonly<{ text: string; query: string }>;
export type Analysis = Readonly<{
  summary: string;
  opinions: string[];
  claims: readonly FoundClaim[];
}>;

/**
 * The shapes that the provider is told. Counts and lengths are left out, because not every provider
 * accepts such rules. The first one has no field for a verdict.
 */
export const analysisShape = z.strictObject({
  summary: z.string(),
  opinions: z.array(z.string()),
  claims: z.array(z.strictObject({ text: z.string(), query: z.string() })),
});
const STATUSES = ["supported", "disputed", "mixed", "insufficient"] as const;
export const comparisonShape = z.strictObject({
  status: z.enum(STATUSES),
  reason: z.string(),
  source_ids: z.array(z.string()),
});

const OPINIONS_MAX_COUNT = 20;
/** One statement of fact is shorter. It goes to a search and is shown as a heading's text. */
const CLAIM_MAX_CHARS = 500;
/** For the text as it comes from the model, before anything else reads it (SR-21). */
const rawText = z.string().max(ANSWER_TEXT_MAX_CHARS);
/** The limits of the contract, so that an answer fails here and not on its way to the screen. */
const { summary: shownText } = jobEvent.options[2].shape;

/** Not strict: what a model adds, for example a verdict, is not read (AC-015b). */
const rawAnalysis = z.object({
  summary: rawText,
  opinions: z.array(rawText).transform((list) => list.slice(0, 2 * OPINIONS_MAX_COUNT)),
  claims: z
    .array(z.object({ text: rawText, query: rawText }))
    .transform((list) => list.slice(0, 2 * CLAIMS_MAX_COUNT)),
});

const HAS_WORD = /[\p{L}\p{N}]/u;
/** Cut before anything is decided about it: one endless sign is cut to nothing. */
const queryOf = (text: string) => cutAt(cleanQuery(text), SEARCH_QUERY_MAX_CHARS);
const isFirst = (claim: FoundClaim, index: number, all: readonly FoundClaim[]) =>
  all.findIndex(({ text }) => text.toLowerCase() === claim.text.toLowerCase()) === index;

/**
 * For `readAnswer`: the summary, and at most five different claims. `source` is the text that was
 * read. Addresses that it does not hold are removed, and from a query all of them.
 */
export function analysisAnswer(source: string): z.ZodType<Analysis> {
  const own = addressesIn(source);
  const lineOf = (text: string) => cleanLine(cleanText(text, own));
  return rawAnalysis
    .transform(({ summary, opinions, claims }) => ({
      summary: cleanText(summary, own),
      opinions: opinions.map(lineOf).filter(Boolean).slice(0, OPINIONS_MAX_COUNT),
      claims: claims
        .map(({ text, query }) => ({ text: cutAt(lineOf(text), CLAIM_MAX_CHARS), query }))
        .map(({ text, query }) => ({ text, query: queryOf(lineOf(query)) || queryOf(text) }))
        .filter(({ text, query }) => text !== "" && HAS_WORD.test(query))
        .filter(isFirst)
        .slice(0, CLAIMS_MAX_COUNT),
    }))
    .pipe(
      z.object({
        summary: shownText,
        opinions: z.array(shownText),
        claims: z.array(z.object({ text: shownText, query: z.string().min(1) })),
      }),
    );
}

export type Comparison = Readonly<{
  status: (typeof STATUSES)[number];
  reason: string;
  sourceIds: readonly string[];
}>;

/** For `readAnswer`. The verdict rule decides what the IDs are worth. */
export const comparisonAnswer = (allowedNames: readonly string[]): z.ZodType<Comparison> =>
  z
    .object({ status: z.enum(STATUSES), reason: rawText, source_ids: z.array(z.string()) })
    .transform(({ status, reason, source_ids }) => ({
      status,
      reason: cleanText(reason, allowedNames),
      sourceIds: source_ids,
    }))
    .refine(({ reason }) => reason === "" || shownText.safeParse(reason).success);
