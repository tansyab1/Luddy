/** SP2 with a made-up worker, joined to the draft work of the same tab as in the panel. */
import { act, render, screen } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { DraftTab } from "@/features/drafting/ui/draft-tab";
import { useDraftWork } from "@/features/drafting/ui/use-draft-work";
import { ResearchTab } from "@/features/research/ui/research-tab";
import { useResearchJobs, useResearchWork } from "@/features/research/ui/use-research-work";
import { useFocusPlan } from "@/shared/lib/use-focus-plan";
import type {
  Destination,
  Incoming,
  PublicState,
  ResearchResult,
  Workspace,
} from "@/shared/messaging/contracts";
import { onStored, source, TAB } from "./draft-tab";

export { CLAIMS, claimsOnly, pageWith, searchResult } from "./research-results";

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
  const [isDrafting, setDrafting] = useState(false);
  const planRef = useFocusPlan();
  if (isDrafting) {
    return (
      <DraftTab
        {...{ work: draftWork, page: shownPage, planRef }}
        destination={place}
        onOpenApp={(route) => opened.push(route)}
      />
    );
  }
  return (
    <ResearchTab
      {...{ work, search, mode }}
      onDrafting={(outcome) => {
        if (outcome === "sent") planRef.current = "cancel";
        setDrafting(true);
      }}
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
