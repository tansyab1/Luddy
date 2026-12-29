/** Made-up results of research, for tests with and without a screen. */
import type { CheckedClaim, ResearchResult } from "@/shared/messaging/contracts";

const page = (sourceId: string, change: object = {}) => ({
  sourceId,
  title: `Title of ${sourceId}`,
  url: `https://news.example/${sourceId}`,
  date: "2025-04-30",
  ...change,
});
export const pageWith = page;

const base = (claimId: string) => ({ claimId, text: `The claim ${claimId}.` });
export const CLAIMS = {
  supported: {
    ...base("one"),
    status: "supported",
    reason: "The report gives the same number.",
    summarisedBy: null,
    sources: [page("s1"), page("s2", { date: null })],
  },
  disputed: {
    ...base("two"),
    status: "disputed",
    reason: "The source reports a fall of about 20 percent, not 50.",
    summarisedBy: null,
    sources: [page("s3")],
  },
  mixed: {
    ...base("three"),
    status: "mixed",
    reason: "Two pages disagree.",
    summarisedBy: null,
    sources: [page("s4")],
  },
  insufficient: {
    ...base("four"),
    status: "insufficient",
    query: "search words for four",
    sources: [page("s5")],
  },
  nothing: {
    ...base("five"),
    status: "insufficient",
    query: "search words for five",
    sources: [],
  },
  notChecked: { ...base("six"), status: "not-checked", query: "search words for six" },
} satisfies Record<string, CheckedClaim>;

type SearchResult = Extract<ResearchResult, { mode: "search" }>;
type ClaimsOnly = Extract<ResearchResult, { mode: "claims-only" }>;
const findings = {
  researchId: "research-1",
  summary: "The post compares teams.",
  opinions: ["Handovers are the real problem."],
  inputShortened: false,
};
export const searchResult = (
  claims: CheckedClaim[] = Object.values(CLAIMS),
  change: Partial<SearchResult> = {},
): SearchResult => ({
  ...findings,
  mode: "search",
  claims,
  usage: { aiRequests: 11, searches: 6 },
  ...change,
});
export const claimsOnly = (change: Partial<ClaimsOnly> = {}): ClaimsOnly => ({
  ...findings,
  mode: "claims-only",
  claims: ["one", "two"].map((id) => ({
    ...base(id),
    status: "not-verified",
    query: `search words for ${id}`,
  })),
  searchFailed: false,
  usage: { aiRequests: 1, searches: 0 },
  ...change,
});
