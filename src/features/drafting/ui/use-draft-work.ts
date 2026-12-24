import { useEffect, useMemo, useState } from "react";
import type { Budget } from "@/shared/lib/text-budget";
import type {
  Destination,
  DraftChange,
  Incoming,
  PostContext,
  Workspace,
} from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { type JobState, useJob } from "@/shared/messaging/use-job";
import { fitSource } from "../domain/fit-source";
import { withinContract } from "./source-fields";
import { type Adjustment, textOf, useDraftSet } from "./use-draft-set";
import { ofTab } from "./use-edit-saver";
import { useSource } from "./use-source";

const NO_SAMPLES: readonly string[] = [];

type Options = Readonly<{
  /** Null in LinkedIn's page: there Chrome names the tab. */
  tabId: number | null;
  /** What the worker has stored for this browser tab. */
  workspace: Workspace | null;
  /** Text that has come for this tab and waits. */
  incoming: Incoming | null;
  destination: Destination;
  /** What the model can take. */
  budget: Budget;
  /** Texts of the size of the user's writing samples. This screen does not get the samples. */
  samples?: readonly string[];
  /** The page beside the panel shows private messages: nothing may be sent. */
  isOff: boolean;
  /** Research is working on this text, so another one must wait. */
  isTextInUse?: boolean;
  /**
   * For a surface that does not follow the store: the set that was made last in this tab. The user can
   * give up its edits, although they are not on this screen.
   */
  latestSetId?: () => string | null;
  /** What is stored has changed, or must be read again. */
  onStored: () => void;
}>;

const errorOf = (job: JobState): AppError | null => (job.status === "error" ? job.error : null);
/** The worker has found edits that this screen did not know about. */
const isAboutEdits = (error: AppError | null) => error?.reason === "edited_drafts";

/** What will be left out of the next request. The same rules as in the worker. */
function useFit(
  source: PostContext,
  drafts: ReturnType<typeof useDraftSet>["set"],
  { budget, samples = NO_SAMPLES }: Options,
) {
  const key = JSON.stringify(source);
  const own = useMemo(
    () => fitSource({ source: JSON.parse(key) as PostContext, budget, samples }),
    [key, budget, samples],
  );
  const isPartForChange = useMemo(
    () =>
      drafts?.drafts.some((draft) => {
        const fit = fitSource({ source: drafts.source, budget, draft: textOf(draft) });
        return fit.status === "fits" && fit.isPartial;
      }) ?? false,
    [drafts, budget],
  );
  const isPartial = own.status === "fits" && own.isPartial;
  return {
    isPartial: isPartial || isPartForChange,
    isWithoutSamples: own.status === "fits" && !isPartial && own.samplesLeftOut > 0,
  };
}

/** Calls `onStored` when a job has ended in a way that changed the store. */
function useStoredAfter(job: JobState, onStored: () => void) {
  const hasChanged = job.status === "done" || isAboutEdits(errorOf(job));
  useEffect(() => {
    if (hasChanged) onStored();
  }, [hasChanged, onStored]);
}

type Parts = Readonly<{
  options: Options;
  text: ReturnType<typeof useSource>;
  drafts: ReturnType<typeof useDraftSet>;
  isPartKnown: boolean;
  isAdjusting: boolean;
}>;

/** The last job for new drafts, with the text that it was given. */
function useDraftJob(onStored: () => void) {
  const { state, start, cancel } = useJob();
  const [sent, setSent] = useState<PostContext | null>(null);
  useStoredAfter(state, onStored);
  return { state, start, cancel, sent, setSent };
}

const draftRequest = ({ options, text, isPartKnown }: Parts, source: PostContext) => {
  const { tabId, destination } = options;
  const { destinationId } = destination;
  const { task } = text.fields;
  return { kind: "draft", task, ...ofTab(tabId), destinationId, source, isPartKnown } as const;
};

/** The set whose edits the user can still give up. Never the same one twice: then it is another one. */
function otherSetId({ latestSetId }: Options, shownId: string | undefined, givenUp: string | null) {
  const latest = latestSetId?.() ?? shownId ?? null;
  return latest === givenUp ? null : latest;
}

/** Sends for new drafts. Edits are never replaced without a question (AC-006c). */
function useDrafting(job: ReturnType<typeof useDraftJob>, parts: Parts) {
  const { options, text, drafts, isAdjusting } = parts;
  const { isOff } = options;
  const { set } = drafts;
  const [solved, setSolved] = useState<AppError | null>(null);
  const [askedFor, setAskedFor] = useState<string | null>(null);
  const [givenUp, setGivenUp] = useState<string | null>(null);
  const { status } = job.state;
  const last = errorOf(job.state);
  const isUnknownEdit = last !== solved && isAboutEdits(last);

  const send = (replaces?: string) => {
    const source = withinContract(text.source);
    setAskedFor(null);
    setSolved(null);
    setGivenUp(replaces ?? null);
    job.setSent(source);
    text.fold();
    job.start({ ...draftRequest(parts, source), ...(replaces !== undefined && { replaces }) });
  };
  const start = (): "sent" | "missing" | "asking" | "off" => {
    if (isOff || isAdjusting) return "off";
    if (!text.check()) return "missing";
    if (set && drafts.hasEdits) {
      setAskedFor(set.setId);
      return "asking";
    }
    send();
    return "sent";
  };
  const keep = () => {
    setAskedFor(null);
    if (isUnknownEdit) setSolved(last);
  };
  const other = isUnknownEdit ? otherSetId(options, set?.setId, givenUp) : null;
  const replace = () => {
    const replaced = isUnknownEdit ? other : (set?.setId ?? null);
    if (replaced !== null && !isOff && text.check()) send(replaced);
  };
  const isAsked = isUnknownEdit ? other !== null : set !== null && askedFor === set.setId;
  return {
    status: isUnknownEdit ? "idle" : status,
    error: last === solved || isUnknownEdit ? null : last,
    question: { isAsking: status !== "running" && isAsked, keep, replace },
    /** Edits stand in the way that this screen cannot show or give up. */
    isBlockedByEdits: isUnknownEdit && other === null,
    start,
    solve: () => setSolved(last),
  } as const;
}

type AdjustJob = ReturnType<typeof useJob>;

/** Sends for another version of one draft. The other drafts stay usable. */
function adjustingWith(job: AdjustJob, last: Adjustment | null, parts: Parts) {
  const { options, drafts, isPartKnown, isAdjusting } = parts;
  const { status } = job.state;
  /** Null: nothing may be sent. */
  const change = (draftId: string, wanted: DraftChange): Adjustment | null => {
    const { set } = drafts;
    const draft = set?.drafts.find((one) => one.draftId === draftId);
    const before = draft ? textOf(draft) : "";
    if (!set || options.isOff || isAdjusting || before.trim() === "") return null;
    drafts.saveNow();
    const { tabId, destination } = options;
    const { destinationId } = destination;
    const { source } = set;
    const base = { kind: "adjust", ...ofTab(tabId), destinationId, source, isPartKnown } as const;
    job.start({ ...base, draftId, text: before, change: wanted });
    return { draftId, change: wanted, before };
  };
  return {
    ...{ last, change, cancel: job.cancel },
    isBusy: isAdjusting,
    isCancelled: status === "cancelled",
    error: errorOf(job.state),
  };
}

/**
 * The work on drafts for one browser tab. Keep it mounted while the user looks at something else:
 * it holds the text that was typed, and leaving it ends a running job.
 */
export function useDraftWork(options: Options) {
  const { tabId, workspace, incoming, isOff, isTextInUse = false, onStored } = options;
  const draftJob = useDraftJob(onStored);
  const adjustJob = useJob();
  const [adjustment, setAdjustment] = useState<Adjustment | null>(null);
  useStoredAfter(adjustJob.state, onStored);
  const isRunning = draftJob.state.status === "running";
  const text = useSource({ workspace, incoming, isRunning: isRunning || isTextInUse });
  const drafts = useDraftSet({
    ...{ tabId, workspace, adjustment },
    ...{ sent: draftJob.sent, draftJob: draftJob.state, adjustJob: adjustJob.state },
  });
  const fit = useFit(text.source, drafts.set, options);
  const isAdjusting = adjustJob.state.status === "running";
  const parts = { options, text, drafts, isPartKnown: fit.isPartial, isAdjusting };
  const { solve, ...drafting } = useDrafting(draftJob, parts);
  const adjusting = adjustingWith(adjustJob, adjustment, parts);
  const hasResult = drafts.set !== null && !drafting.error && drafting.status !== "cancelled";
  return {
    ...drafting,
    ...{ tabId, drafts, fit, isOff, onStored, set: drafts.set, cancel: draftJob.cancel },
    text: { ...text, isFolded: text.isFolded && (isRunning || hasResult) },
    /** The last selection came from a page with private messages, and was not kept. */
    isSelectionDiscarded: incoming !== null && incoming.source === null,
    adjusting: {
      ...adjusting,
      change: (draftId: string, change: DraftChange) => {
        const started = adjusting.change(draftId, change);
        if (started) setAdjustment(started);
      },
    },
    /** The user has removed the cause of the error. The text stays open, with the button below it. */
    dismissError: () => {
      solve();
      text.unfold();
    },
  };
}

export type DraftWork = ReturnType<typeof useDraftWork>;
