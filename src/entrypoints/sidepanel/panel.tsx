import { useState } from "react";
import { DraftTab } from "@/features/drafting/ui/draft-tab";
import { PanelLayout } from "@/features/panel/ui/panel-layout";
import {
  Loading,
  missingStep,
  type MissingStep,
  ReadError,
  SetupNeeded,
} from "@/features/panel/ui/setup-needed";
import { useActiveTab } from "@/features/panel/ui/use-active-tab";
import { ResearchTab } from "@/features/research/ui/research-tab";
import { common } from "@/shared/i18n/en/common";
import { panel } from "@/shared/i18n/en/panel";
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

type WorkProps = Readonly<{ tabId: number; name: TabName; onName: (name: TabName) => void }>;

/** The two views on the work of one browser tab. */
function Work({ tabId, name, onName }: WorkProps) {
  const work = useWorkerData("workspace.get", { tabId });
  if (work.status === "loading") return <Loading />;
  if (work.status === "error") {
    return <ReadError title={panel.cannotReadTab} onTryAgain={work.askAgain} />;
  }
  const { workspace } = work.data;
  const items = [
    { value: "draft", label: panel.tabs.draft, content: <DraftTab workspace={workspace} /> },
    {
      value: "research",
      label: panel.tabs.research,
      content: <ResearchTab workspace={workspace} />,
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

/** The state for one browser tab: what is missing, or the work. */
function PanelOfTab({ tabId }: { tabId: number }) {
  const state = useWorkerData("state.get", { tabId });
  const [name, setName] = useState<TabName>("draft");
  const step = state.status === "ready" ? missingStep(state.data) : null;
  const view = state.status === "ready" ? (step ?? "ready") : state.status;
  const announcement = useAnnouncement(view);
  return (
    <>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {view === "loading" && <Loading />}
      {view === "error" && <ReadError title={common.app.cannotRead} onTryAgain={state.askAgain} />}
      {step && <SetupNeeded step={step} />}
      {/* The key: nothing of one browser tab may be seen beside another. */}
      {view === "ready" && <Work key={tabId} tabId={tabId} name={name} onName={setName} />}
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
