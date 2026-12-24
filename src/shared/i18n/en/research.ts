/** SP2. The names of the search services come from their descriptions (R-030). */
import type { CheckedClaim, UnverifiedClaim } from "@/shared/messaging/contracts";

type ClaimStatus = CheckedClaim["status"] | UnverifiedClaim["status"];

/** The labels of the design system, "Verdict colours". */
const statuses = {
  supported: "Supported",
  disputed: "Disputed",
  mixed: "Mixed evidence",
  insufficient: "Insufficient evidence",
  "not-checked": "Not checked",
  "not-verified": "Not verified",
} as const satisfies Record<ClaimStatus, string>;

const counted = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;
const requestsIn = (count: number) => counted(count, "AI request", "AI requests");

type Usage = Readonly<{ aiRequests: number; searches: number | null }>;
function used({ aiRequests, searches }: Usage): string {
  const requests = `This check used ${requestsIn(aiRequests)}`;
  if (searches === null) return `${requests}, including web searches.`;
  return `${requests} and ${searches === 0 ? "no search" : counted(searches, "search", "searches")}.`;
}

export const research = {
  title: "Research",
  empty: {
    title: "Check a post",
    text: "Select or paste a post's text here.",
    /** With the control in LinkedIn's page. */
    textWithPage: "Choose Research this post on a LinkedIn post, or select or paste its text here.",
  },
  commentText: "Comment text",
  commentTextMissing: "Add the comment text first.",
  notice: {
    title: "Before the first search.",
    text: ({ service }: { service: string }) =>
      `Luddy will turn claims into search queries and send them to ${service}. They may contain details from the post. Your provider or search account may charge for this.`,
  },
  /** RS-17: the most that one check can take. */
  cost: {
    native:
      "Checking one post can take up to 11 AI requests. Five of them search the web, and each of those can run several searches that you pay for.",
    service: "Checking one post can take up to 6 AI requests and 5 searches.",
    none: "Listing the claims takes 1 AI request.",
  },
  steps: {
    reading: "Reading the text",
    "finding-claims": "Finding claims",
    searching: "Searching for sources",
    comparing: "Comparing",
  },
  comparingOf: ({ done, total }: { done: number; total: number }) =>
    `Comparing ${done} of ${total}`,
  /** Announced once for all claims. */
  comparingAll: ({ total }: { total: number }) =>
    `Comparing ${counted(total, "claim", "claims")} with their sources`,
  resultsFor: ({ excerpt }: { excerpt: string }) => `Results for “${excerpt}”`,
  summary: "Summary",
  claims: "Claims",
  opinions: "Opinions, not checked",
  aiCanBeWrong: "AI can be wrong. Open the sources before you rely on this.",
  statuses,
  claimNumber: ({ number }: { number: number }) => `Claim ${number}:`,
  claimToCome: ({ number }: { number: number }) => `Claim ${number}`,
  counts: ({ total, found }: { total: number; found: string }) =>
    `${counted(total, "claim", "claims")}: ${found}`,
  countNotVerified: ({ total }: { total: number }) =>
    `${counted(total, "claim", "claims")}, not verified`,
  nothingToCheck: "No checkable claims in this text.",
  sources: "Sources",
  noDate: "date not shown",
  /** ADR-0006 lets a verdict rest on what a searching model wrote about the pages. */
  summarisedBy: ({ provider }: { provider: string }) =>
    `Based on ${provider}'s summary of these pages. Open a source to check.`,
  insufficient: "The search found nothing that settles this claim. That does not mean it is false.",
  notConclusive: "Read but not conclusive",
  searchYourself: "Search it yourself",
  suggestedSearch: "Suggested search",
  notChecked: "The search stopped before this claim.",
  claimsOnly: {
    title: "Claims only.",
    noSource:
      "Luddy has no search source, so it cannot check these. A model's memory is not evidence.",
    noSearch: "No search ran, so Luddy has not checked these. A model's memory is not evidence.",
    failed: "Search is unavailable. Showing claims only.",
    memory: "A model's memory is not evidence.",
  },
  stopped: ({ number, total }: { number: number; total: number }) =>
    `Stopped at claim ${number} of ${total}.`,
  used,
  replaceDrafts: "These results are for another text. The drafts that you changed will be deleted.",
  buttons: {
    research: "Research this text",
    searchAndCheck: "Search and check",
    listOnly: "List claims only",
    copyQuery: "Copy query",
    addSource: "Add a search source",
    checkClaim: "Check this claim",
    again: "Research again",
    keepDrafts: "Keep drafts",
    replaceDrafts: "Replace drafts",
  },
} as const;
