/** SP2 with a made-up worker, joined to the draft work of the same tab as in the panel. */
import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { useDraftWork } from "@/features/drafting/ui/use-draft-work";
import { ResearchTab } from "@/features/research/ui/research-tab";
import { useResearchJobs, useResearchWork } from "@/features/research/ui/use-research-work";
import type {
  CheckedClaim,
  Destination,
  Incoming,
  PublicState,
  ResearchResult,
  Workspace,
} from "@/shared/messaging/contracts";
import { onStored, source, TAB } from "./draft-tab";

export const destination: Destination = {
  destinationId: "shown",
  providerLabel: "OpenAI",
  model: "model-a",
  draftText: "Sends to OpenAI, model-a.",
  researchText: "Sends to OpenAI, model-a, including its web search.",
  icon: "cloud",
};
export const NATIVE: PublicState["search"] = {
  source: "native",
  service: "openai",
  label: "OpenAI",
  needsNotice: false,
};
export const TAVILY: PublicState["search"] = {
  source: "tavily",
  service: "tavily",
  label: "Tavily",
  needsNotice: false,
};
export const NO_SEARCH: PublicState["search"] = {
  source: "none",
  service: null,
  label: null,
  needsNotice: false,
};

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

export const workspaceOf = (
  research: ResearchResult | null,
  change: Partial<Workspace> = {},
): Workspace => ({ task: "comment", source: source(), draftSet: null, research, ...change });

export type Options = Partial<
  Readonly<{
    workspace: Workspace | null;
    incoming: Incoming | null;
    search: PublicState["search"];
    destination: Destination;
    page: PublicState["page"];
    mode: PublicState["mode"];
    budget: { maxChars: number; maxBytes: number | null };
  }>
>;
export const opened: string[] = [];

const Tab = (options: Options) => {
  const { workspace = null, incoming = null, page: shownPage = "unknown" } = options;
  const {
    search = NATIVE,
    mode = "side-panel",
    budget = { maxChars: 12_000, maxBytes: null },
  } = options;
  const place = options.destination ?? destination;
  const jobs = useResearchJobs();
  const common = { tabId: TAB, workspace, budget, isOff: shownPage === "messaging", onStored };
  const draftWork = useDraftWork({
    ...common,
    ...{ incoming, destination: place, isTextInUse: jobs.isRunning },
  });
  const work = useResearchWork({ ...common, jobs, draftWork, destination: place, search });
  return (
    <ResearchTab
      {...{ work, search, mode }}
      destination={place}
      page={shownPage}
      onOpenApp={(route) => opened.push(route)}
    />
  );
};

export function showResearch(options: Options = {}) {
  opened.length = 0;
  const view = render(<Tab {...options} />, { wrapper: StrictMode });
  return {
    change: (next: Options) =>
      act(async () => {
        view.rerender(<Tab {...next} />);
        await Promise.resolve();
      }),
  };
}

export const h4s = () =>
  screen.queryAllByRole("heading", { level: 4 }).map((one) => one.textContent);
export const h3s = () =>
  screen.queryAllByRole("heading", { level: 3 }).map((one) => one.textContent);
