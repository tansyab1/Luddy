import { useEffect, useMemo, useRef, useState } from "react";
import { DraftTab } from "@/features/drafting/ui/draft-tab";
import { type StartOutcome, useDraftWork } from "@/features/drafting/ui/use-draft-work";
import { openApp } from "@/features/panel/ui/open-app";
import { PanelLayout } from "@/features/panel/ui/panel-layout";
import {
  Loading,
  missingStep,
  type MissingStep,
  ReadError,
  SetupNeeded,
} from "@/features/panel/ui/setup-needed";
import { useAddressChange } from "@/features/panel/ui/use-address-change";
import { useActiveTab } from "@/features/panel/ui/use-active-tab";
import { ResearchTab } from "@/features/research/ui/research-tab";
import { useResearchJobs, useResearchWork } from "@/features/research/ui/use-research-work";
import { WORKSPACES_MAX_COUNT } from "@/shared/config/limits";
import { common } from "@/shared/i18n/en/common";
import { panel } from "@/shared/i18n/en/panel";
import { standInFor, textBudget } from "@/shared/lib/text-budget";
import type { Destination, PublicState, ResponseData } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { useFocusPlan } from "@/shared/lib/use-focus-plan";
import { useWorkerData } from "@/shared/messaging/use-state";
import { Tabs } from "@/shared/ui/tabs";

type View = "loading" | "error" | "ready" | MissingStep;
type TabName = "draft" | "research";

/** What a screen reader hears when the view changes by itself. An error is an alert already. */
const announcementOf = (view: View): string => {
  if (view === "ready") return panel.ready;
  return view === "error" || view === "loading" ? "" : panel.setup[view].title;
};

/** Silent for the first view, because opening the panel is no change. */
function useAnnouncement(view: View): string {
  const [last, setLast] = useState<View>("loading");
  const [words, setWords] = useState("");
  if (view !== "loading" && view !== last) {
    setLast(view);
    if (last !== "loading") setWords(announcementOf(view));
  }
  return words;
}

type WorkProps = Readonly<{
  tabId: number;
  state: Pick<PublicState, "page" | "mode" | "textBudget" | "sampleBytes" | "search"> &
    Readonly<{ destination: Destination }>;
  /** The user looks at this browser tab now. */
  isActive: boolean;
  name: TabName;
  onName: (name: TabName) => void;
}>;

type LoadedWorkProps = WorkProps &
  Readonly<{ data: ResponseData<"workspace.get">; onStored: () => void }>;
const CLOUD_BUDGET = textBudget(null);

/** In place of the writing samples, for the notice about what is left out. The same until it changes. */
function useSampleRoom(sampleBytes: readonly number[]): readonly string[] {
  const key = JSON.stringify(sampleBytes);
  return useMemo(() => (JSON.parse(key) as number[]).map(standInFor), [key]);
}

/** Text that comes for a tab is shown in the view that it was sent to. */
function useIncomingView({ data: { incoming }, isActive, onName }: LoadedWorkProps) {
  const seenId = useRef<string | null>(null);
  useEffect(() => {
    if (!isActive || !incoming || incoming.incomingId === seenId.current) return;
    seenId.current = incoming.incomingId;
    onName(incoming.tab);
  }, [isActive, incoming, onName]);
}

/** From findings in Research to their drafts. The focus goes along: to Cancel, or to a question. */
function useDraftView(onName: LoadedWorkProps["onName"]) {
  const planRef = useFocusPlan();
  const show = (outcome: StartOutcome) => {
    if (outcome === "sent") planRef.current = "cancel";
    onName("draft");
  };
  return { planRef, show };
}

/** Holds the work of one browser tab also while another tab is active, and shows nothing then. */
function LoadedWork(props: LoadedWorkProps) {
  const { data, state, tabId, isActive, name, onName, onStored } = props;
  const { workspace, incoming } = data;
  const { destination, page, mode, search } = state;
  useIncomingView(props);
  const jobs = useResearchJobs();
  const both = {
    ...{ tabId, workspace, destination, onStored },
    budget: state.textBudget ?? CLOUD_BUDGET,
    isOff: page === "messaging",
  };
  const samples = useSampleRoom(state.sampleBytes);
  const draftWork = useDraftWork({ ...both, samples, incoming, isTextInUse: jobs.isRunning });
  const researchWork = useResearchWork({ ...both, jobs, draftWork, search });
  const { planRef, show } = useDraftView(onName);
  if (!isActive) return null;
  const items = [
    {
      value: "draft",
      label: panel.tabs.draft,
      content: (
        <DraftTab {...{ destination, page, planRef }} work={draftWork} onOpenApp={openApp} />
      ),
    },
    {
      value: "research",
      label: panel.tabs.research,
      content: (
        <ResearchTab
          {...{ destination, page, mode, search }}
          work={researchWork}
          onOpenApp={openApp}
          onDrafting={show}
        />
      ),
    },
  ];
  return (
    <Tabs
      aria-label={panel.tabs.name}
      items={items}
      value={name}
      onValueChange={(value) => onName(value as TabName)}
    />
  );
}

/** The two views on the work of one browser tab. */
function Work(props: WorkProps) {
  const { tabId, isActive } = props;
  const work = useWorkerData("workspace.get", { tabId });
  const { askAgain } = work;
  const wasActive = useRef(isActive);
  // The card in the page may have made drafts for this tab while the user was elsewhere.
  useEffect(() => {
    if (isActive && !wasActive.current) askAgain();
    wasActive.current = isActive;
  }, [isActive, askAgain]);
  if (work.status === "loading") return isActive ? <Loading /> : null;
  const data = work.status === "ready" ? work.data : work.last;
  // After an error the work stays: it holds what the user typed, and perhaps a running job.
  return (
    <>
      {work.status === "error" && isActive && (
        <ReadError title={panel.cannotReadTab} onTryAgain={askAgain} />
      )}
      {data && <LoadedWork {...props} data={data} onStored={askAgain} />}
    </>
  );
}

/** The browser tabs that the user has looked at since the panel opened, this one included. */
function useVisitedTabs(tabId: number): readonly number[] {
  const [visited, setVisited] = useState<readonly number[]>([tabId]);
  if (visited.at(-1) === tabId) return visited;
  // The worker keeps no more than this either.
  const next = [...visited.filter((one) => one !== tabId), tabId].slice(-WORKSPACES_MAX_COUNT);
  setVisited(next);
  return next;
}

/** The only error in which the worker has read that the user still agrees. */
const isAgreedError = ({ reason }: AppError) => reason === "settings_unreadable";

/**
 * The state for one browser tab: what is missing, or the work. After an error the work is kept, but
 * it is shown only while the user has certainly agreed.
 */
function PanelOfTab({ tabId }: { tabId: number }) {
  const state = useWorkerData("state.get", { tabId });
  useAddressChange(
    tabId,
    state.status === "ready" && state.data.page !== "unknown",
    state.askAgain,
  );
  const [name, setName] = useState<TabName>("draft");
  const visited = useVisitedTabs(tabId);
  const step = state.status === "ready" ? missingStep(state.data) : null;
  const view = state.status === "ready" ? (step ?? "ready") : state.status;
  const announcement = useAnnouncement(view);
  const known =
    state.status === "error" ? state.last : state.status === "ready" ? state.data : null;
  const destination = known && !missingStep(known) ? known.destination : null;
  const canShow = state.status !== "error" || isAgreedError(state.error);
  return (
    <>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {view === "loading" && <Loading />}
      {view === "error" && <ReadError title={common.app.cannotRead} onTryAgain={state.askAgain} />}
      {step && <SetupNeeded step={step} />}
      {/* The key: nothing of one browser tab may be seen beside another. */}
      {known &&
        destination &&
        visited.map((one) => (
          <Work
            key={one}
            tabId={one}
            state={{ ...known, destination }}
            isActive={canShow && one === tabId}
            name={name}
            onName={setName}
          />
        ))}
    </>
  );
}

/** SP1 to SP3: the side panel, which follows the active browser tab. */
export function Panel() {
  const tab = useActiveTab();
  return (
    <PanelLayout>
      {tab.status === "loading" && <Loading />}
      {tab.status === "error" && (
        <ReadError title={panel.cannotReadTab} onTryAgain={tab.askAgain} />
      )}
      {tab.status === "ready" && <PanelOfTab tabId={tab.tabId} />}
    </PanelLayout>
  );
}
