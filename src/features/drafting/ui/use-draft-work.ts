import { useEffect, useState } from "react";
import { ask } from "@/shared/messaging/client";
import type { Destination, Draft, PostContext, Workspace } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { type JobState, useJob } from "@/shared/messaging/use-job";
import { useEditSaver } from "./use-edit-saver";

export type ShownDraft = Draft & Readonly<{ editedText: string | null }>;
type DraftSet = Readonly<{
  setId: string;
  /** The text that the drafts were made from. */
  sourceText: string;
  drafts: readonly ShownDraft[];
}>;

const storedSet = (workspace: Workspace | null): DraftSet | null =>
  workspace?.draftSet
    ? {
        setId: workspace.draftSet.setId,
        sourceText: workspace.source.text,
        drafts: workspace.draftSet.drafts,
      }
    : null;

const newSet = (job: JobState, sourceText: string): DraftSet | null =>
  job.status === "done" && job.result.kind === "draft"
    ? {
        setId: job.result.setId,
        sourceText,
        drafts: job.result.drafts.map((draft) => ({ ...draft, editedText: null })),
      }
    : null;

/** Only what the user sees on the screen is sent. Replies and other comments have their own task. */
const sourceOf = (text: string, stored: PostContext | undefined): PostContext => ({
  origin: stored?.origin ?? "pasted",
  text,
  target: null,
  comments: [],
  isShortened: stored?.isShortened ?? false,
  hasMedia: stored?.hasMedia ?? false,
});

type Options = Readonly<{
  tabId: number;
  /** What the worker has stored for this browser tab. */
  workspace: Workspace | null;
  destination: Destination;
  /** A job has changed what is stored. */
  onStored: () => void;
}>;

/** The drafts on the screen: the newer ones of the last job and of the store. */
function useDraftSet({ tabId, workspace }: Options, job: JobState, sentText: string) {
  const [seen, setSeen] = useState({ workspace, job });
  const [set, setSet] = useState(() => storedSet(workspace));
  const { saveEdit, unsaved } = useEditSaver(tabId);
  if (seen.workspace !== workspace || seen.job !== job) {
    setSeen({ workspace, job });
    const stored = storedSet(workspace);
    const hasNewStore = stored?.setId !== storedSet(seen.workspace)?.setId;
    if (seen.job !== job) setSet(newSet(job, sentText) ?? set);
    // The set of the last job comes back from the store later. By then the user may have typed.
    else if (hasNewStore && stored?.setId !== set?.setId) setSet(stored);
  }

  const edit = (draftId: string, text: string) => {
    if (!set) return;
    const drafts = set.drafts.map((draft) =>
      draft.draftId === draftId ? { ...draft, editedText: text } : draft,
    );
    setSet({ ...set, drafts });
    saveEdit({ setId: set.setId, draftId, text });
  };
  /** Only counted. Nothing on the screen depends on the answer. */
  const reportCopy = () => {
    if (set) void ask("draft.used", { tabId, setId: set.setId, how: "copy" });
  };
  return { set, unsaved, edit, reportCopy };
}

/** The text of the post, as the user sees it. */
function usePostText(workspace: Workspace | null) {
  const storedText = workspace?.source.text ?? "";
  const [text, setText] = useState(storedText);
  const [isFolded, setFolded] = useState(Boolean(workspace?.draftSet));
  const [isMissing, setMissing] = useState(false);
  const change = (next: string) => {
    setText(next);
    setMissing(false);
  };
  /** Folds the text, because it is used now. False: there is none. */
  const use = (): boolean => {
    const hasText = text.trim() !== "";
    setMissing(!hasText);
    setFolded(hasText);
    return hasText;
  };
  return { text, isFolded, isMissing, change, use, unfold: () => setFolded(false) };
}

/**
 * The work on drafts for one browser tab. Keep it mounted while the user looks at something else:
 * it holds the text that was typed, and leaving it ends a running job.
 */
export function useDraftWork(options: Options) {
  const { tabId, workspace, destination, onStored } = options;
  const post = usePostText(workspace);
  const { state: job, start: startJob, cancel } = useJob();
  const [sentText, setSentText] = useState("");
  const [solved, setSolved] = useState<AppError | null>(null);
  const { set, unsaved, edit, reportCopy } = useDraftSet(options, job, sentText);
  const isDone = job.status === "done";
  useEffect(() => {
    if (isDone) onStored();
  }, [isDone, onStored]);

  /** False: nothing was sent, because there is no text. */
  const start = (): boolean => {
    if (!post.use()) return false;
    setSentText(post.text);
    startJob({
      kind: "draft",
      task: "comment",
      tabId,
      destinationId: destination.destinationId,
      source: sourceOf(post.text, workspace?.source),
    });
    return true;
  };
  const error = job.status === "error" && job.error !== solved ? job.error : null;
  const isRunning = job.status === "running";
  return {
    post: {
      ...post,
      origin: workspace?.source.origin ?? "pasted",
      isChanged: post.text !== (workspace?.source.text ?? ""),
      isFolded:
        post.isFolded && (isRunning || (set !== null && !error && job.status !== "cancelled")),
    },
    status: job.status,
    error,
    set,
    unsaved,
    start,
    cancel,
    edit,
    reportCopy,
    /** The user has removed the cause of the error. The text stays open, with the button below it. */
    dismissError: () => {
      setSolved(error);
      post.unfold();
    },
  };
}

export type DraftWork = ReturnType<typeof useDraftWork>;
