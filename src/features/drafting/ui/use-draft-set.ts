import { useState } from "react";
import { ask } from "@/shared/messaging/client";
import type { Draft, DraftChange, PostContext, Workspace } from "@/shared/messaging/contracts";
import type { JobState } from "@/shared/messaging/use-job";
import type { ShownDraft } from "@/shared/ui/draft-ledger";
import { ofTab, useEditSaver } from "./use-edit-saver";

type DraftSet = Readonly<{
  setId: string;
  /** The text that the drafts were made from. */
  source: PostContext;
  drafts: readonly ShownDraft[];
  /** Source links that had no room below the drafts. */
  linksLeftOut: number;
}>;
/** The last request that changed one draft, with the text that it was given. */
export type Adjustment = Readonly<{ draftId: string; change: DraftChange; before: string }>;
type Undo = Readonly<{ kind: DraftChange["kind"]; before: string }>;

const NO_UNDO: ReadonlyMap<string, Undo> = new Map();

const storedSet = (workspace: Workspace | null): DraftSet | null =>
  workspace?.draftSet
    ? {
        setId: workspace.draftSet.setId,
        source: workspace.source,
        drafts: workspace.draftSet.drafts,
        linksLeftOut: workspace.draftSet.links?.leftOut ?? 0,
      }
    : null;

const newSet = (job: JobState, source: PostContext | null): DraftSet | null =>
  source && job.status === "done" && job.result.kind === "draft"
    ? {
        setId: job.result.setId,
        source,
        drafts: job.result.drafts.map((draft) => ({ ...draft, editedText: null })),
        linksLeftOut: job.result.linksLeftOut ?? 0,
      }
    : null;

const newDraftOf = (job: JobState): Draft | null =>
  job.status === "done" && job.result.kind === "adjust" ? job.result.draft : null;

type Change = Readonly<{ editedText: string }> & Pick<Draft, "quotesSample">;
const withChange = (set: DraftSet, draftId: string, change: Change): DraftSet => ({
  ...set,
  drafts: set.drafts.map((draft) => (draft.draftId === draftId ? { ...draft, ...change } : draft)),
});
const without = (undos: typeof NO_UNDO, draftId: string) =>
  undos.has(draftId) ? new Map([...undos].filter(([key]) => key !== draftId)) : undos;

export const textOf = ({ text, editedText }: ShownDraft): string => editedText ?? text;
/** Also after Shorter: the user's words may be in that text. */
const isEdited = (draft: ShownDraft) => textOf(draft) !== draft.text;

type Sources = Readonly<{
  tabId: number | null;
  workspace: Workspace | null;
  draftJob: JobState;
  /** The text of the last draft job. */
  sent: PostContext | null;
  adjustJob: JobState;
  adjustment: Adjustment | null;
}>;

type Shown = Readonly<{
  set: DraftSet | null;
  undos: typeof NO_UNDO;
  /** The user has changed something since the drafts were read, and that counts. */
  isTouched: boolean;
}>;
const untouched = (set: DraftSet | null, before?: Shown): Shown => ({
  set,
  undos: before && before.set?.setId === set?.setId ? before.undos : NO_UNDO,
  isTouched: false,
});

/** The new version of one draft, with the way back. */
function withAdjusted(shown: Shown, { adjustJob, adjustment }: Sources): Shown {
  const changed = newDraftOf(adjustJob);
  if (!shown.set || !adjustment || !changed) return shown;
  const { text: editedText, quotesSample } = changed;
  const { draftId, change, before } = adjustment;
  return {
    set: withChange(shown.set, draftId, { editedText, ...(quotesSample && { quotesSample }) }),
    undos: new Map([...shown.undos, [draftId, { kind: change.kind, before }]]),
    isTouched: true,
  };
}

/**
 * What the store has now. The set of the last job comes back from there later, and by then the user
 * may have typed.
 */
function withStored(shown: Shown, now: Workspace | null, before: Workspace | null): Shown {
  const stored = storedSet(now);
  const [id, shownId] = [stored?.setId, shown.set?.setId];
  const isOther = id !== before?.draftSet?.setId && id !== shownId;
  return isOther || (id === shownId && !shown.isTouched) ? untouched(stored, shown) : shown;
}

function received(shown: Shown, now: Sources, seen: Sources): Shown {
  const drafted = seen.draftJob === now.draftJob ? null : newSet(now.draftJob, now.sent);
  const first = drafted ? untouched(drafted) : shown;
  const second = seen.adjustJob === now.adjustJob ? first : withAdjusted(first, now);
  const { workspace } = now;
  return seen.workspace === workspace ? second : withStored(second, workspace, seen.workspace);
}

/** The drafts on the screen: the newer ones of the last job and of the store, with every change. */
export function useDraftSet(sources: Sources) {
  const { tabId, workspace, draftJob, adjustJob } = sources;
  const [seen, setSeen] = useState(sources);
  const [shown, setShown] = useState(() => untouched(storedSet(workspace)));
  const { saveEdit, saveNow, unsaved } = useEditSaver(tabId);
  const hasNews =
    seen.workspace !== workspace || seen.draftJob !== draftJob || seen.adjustJob !== adjustJob;
  if (hasNews) {
    setSeen(sources);
    setShown(received(shown, sources, seen));
  }

  const { set, undos } = shown;
  const edit = (draftId: string, text: string) => {
    if (!set) return;
    const next = withChange(set, draftId, { editedText: text });
    setShown({ set: next, undos: without(undos, draftId), isTouched: true });
    saveEdit({ setId: set.setId, draftId, text });
  };
  const undo = (draftId: string) => {
    const last = undos.get(draftId);
    if (last) edit(draftId, last.before);
  };
  /** Only counted. Nothing on the screen depends on the answer. */
  const reportUse = (how: "copy" | "insert") => {
    if (set) void ask("draft.used", { ...ofTab(tabId), setId: set.setId, how });
  };
  return {
    ...{ set, unsaved, edit, undo, reportUse },
    hasEdits: set?.drafts.some(isEdited) ?? false,
    adjusted: new Map([...undos].map(([draftId, { kind }]) => [draftId, kind])),
    /** Before a request that changes a stored draft, so that no older text arrives after it. */
    saveNow,
    clear: () => setShown(untouched(null)),
  };
}
