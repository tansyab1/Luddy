/**
 * What a search has found (ADR-0006, SR-12). Only the registry can give a claim a source, and only
 * the search part of an answer goes into the registry.
 */
import type { CallContext } from "@/features/providers/domain/provider";
import { SOURCES_PER_CLAIM_MAX_COUNT } from "@/shared/config/limits";
import { parseAddress } from "@/shared/lib/address";
import { cutAt } from "@/shared/lib/text-budget";
import { LABEL_MAX_CHARS, type Source } from "@/shared/messaging/contracts";
import type { ProviderType } from "@/shared/messaging/errors";
import { cleanLine } from "./text";

/** One claim and nothing else: no post, no other claim, no voice (NR-110). */
export type ClaimQuery = Readonly<{
  /** The claim in the words of the post, for a model that searches. */
  claim: string;
  /** At most 200 characters, for a search service. */
  query: string;
}>;

/** A page as the search names it. Nothing of it is checked yet. */
export type Page = Readonly<{
  url: string;
  title: string | null;
  date: string | null;
  /** Words about the page, as the search gives them. Empty: it gave none. */
  excerpt: string;
}>;

export type Evidence = Readonly<{
  pages: readonly Page[];
  /**
   * The provider whose model wrote the excerpts in its own words. Null: they are quoted from the
   * pages. A verdict on a summary has to say so.
   */
  summarisedBy: ProviderType | null;
  /** How many searches the provider reports. Null: it did not say. */
  searches: number | null;
}>;

/** Where evidence comes from: the provider's own search or a search service. One request each time. */
export type EvidenceSource<Context = CallContext> = Readonly<{
  search: (query: ClaimQuery, context: Context) => Promise<Evidence>;
}>;

export type RegisteredSource = Source & Readonly<{ excerpt: string }>;

export const EXCERPT_MAX_CHARS = 1_500;
/** For text as it comes, before anything else reads it (SR-21). */
const RAW_TEXT_MAX_CHARS = 4 * EXCERPT_MAX_CHARS;
/** The longest address that a message may hold. */
const ADDRESS_MAX_CHARS = 2_048;

// The date
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})/;
const MONTH_FIRST = /^([a-z]{3})[a-z]{0,6} (\d{1,2}), (\d{4})$/i;
const DAY_FIRST = /^(?:[a-z]{3}, )?(\d{1,2}) ([a-z]{3}) (\d{4})\b/i;

function isoDay(year: string, month: number, day: string): string | null {
  const date = new Date(Date.UTC(Number(year), month - 1, Number(day)));
  const isReal = date.getUTCMonth() === month - 1 && date.getUTCDate() === Number(day);
  return isReal ? date.toISOString().slice(0, 10) : null;
}
const monthOf = (name: string) => MONTHS.indexOf(name.toLowerCase()) + 1;

/** The day as the source writes it, so no time zone can move it. Null: "date not shown". */
export function readableDay(date: string | null): string | null {
  const text = date ?? "";
  const [, year = "", month = "", day = ""] = ISO_DAY.exec(text) ?? [];
  if (year) return isoDay(year, Number(month), day);
  const [, name = "", dayAfter = "", yearLast = ""] = MONTH_FIRST.exec(text) ?? [];
  if (name) return isoDay(yearLast, monthOf(name), dayAfter);
  const [, dayBefore = "", shortName = "", yearEnd = ""] = DAY_FIRST.exec(text) ?? [];
  return shortName ? isoDay(yearEnd, monthOf(shortName), dayBefore) : null;
}

// The registry
/** Only the web, and no name before the host that could pass for another one (AC-013c). */
function shownAddress(url: string): URL | null {
  const address = url.length > ADDRESS_MAX_CHARS ? null : parseAddress(url);
  if (!address || !/^https?:$/.test(address.protocol)) return null;
  const isPlain = address.username === "" && address.password === "";
  return isPlain && address.href.length <= ADDRESS_MAX_CHARS ? address : null;
}

const beginningOf = (text: string) => text.slice(0, RAW_TEXT_MAX_CHARS);

function pagesByAddress(pages: readonly Page[]): readonly (Page & { address: URL })[] {
  const found = new Map<string, Page & { address: URL }>();
  for (const page of pages) {
    const address = shownAddress(page.url);
    if (!address) continue;
    const excerpt = cutAt(cleanLine(beginningOf(page.excerpt)), EXCERPT_MAX_CHARS);
    const earlier = found.get(address.href);
    if (!earlier || (earlier.excerpt === "" && excerpt !== "")) {
      found.set(address.href, { ...page, excerpt, address });
    }
  }
  return [...found.values()];
}

/**
 * At most five pages with IDs of Luddy's own. Pages with an excerpt come first: nothing can be
 * concluded from the others.
 */
export function buildRegistry(pages: readonly Page[]): readonly RegisteredSource[] {
  const usable = pagesByAddress(pages);
  const withWords = usable.filter(({ excerpt }) => excerpt !== "");
  const without = usable.filter(({ excerpt }) => excerpt === "");
  return [...withWords, ...without]
    .slice(0, SOURCES_PER_CLAIM_MAX_COUNT)
    .map(({ address, title, date, excerpt }, index) => ({
      sourceId: `s${index + 1}`,
      // Cut before the choice: one endless sign is cut to nothing.
      title:
        cutAt(cleanLine(beginningOf(title ?? "")), LABEL_MAX_CHARS) ||
        cutAt(address.host, LABEL_MAX_CHARS),
      url: address.href,
      date: readableDay(date),
      excerpt,
    }));
}

/** What a screen gets. The excerpt was for the comparison only. */
export const sourceOf = ({ sourceId, title, url, date }: RegisteredSource): Source => ({
  sourceId,
  title,
  url,
  date,
});

/** The names of the shown sources, which a reason may use: "reuters.com says …". */
export const namesOf = (registry: readonly RegisteredSource[]): readonly string[] =>
  registry.flatMap(({ url }) => {
    const { host } = new URL(url);
    return [host, host.replace(/^www\./, "")];
  });
