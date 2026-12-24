import { useEffect, useState } from "react";
import { withinContract } from "@/features/drafting/ui/source-fields";
import type { DraftWork } from "@/features/drafting/ui/use-draft-work";
import type { Budget } from "@/shared/lib/text-budget";
import { ask } from "@/shared/messaging/client";
import type {
  Destination,
  PostContext,
  PublicState,
  SearchingService,
  Workspace,
} from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { isSameText } from "@/shared/messaging/same-text";
import { type JobState, useJob } from "@/shared/messaging/use-job";
import { fitResearchWithin } from "../domain/research-text";
import { drafterFor } from "./draft-with-findings";
import { inTextOrder, newResult, shownResult, withChecked } from "./findings";

/** The two jobs of this view. The draft work must know of them: they use the same text. */
export function useResearchJobs() {
  const [whole, one] = [useJob(), useJob()];
  const isRunning = whole.state.status === "running";
  return { whole, one, isRunning, isChecking: one.state.status === "running" };
}

/** One press of a button that sends. */
type Check = Readonly<{ kind: "check"; researchId: string; claimId: string }>;
type Request =
  Readonly<{ kind: "research"; mode: "search" | "claims-only"; replaces?: string }> | Check;

type Options = Readonly<{
  tabId: number;
  workspace: Workspace | null;
  destination: Destination;
  search: PublicState["search"];
  budget: Budget;
  /** The page beside the panel shows private messages: nothing may be sent. */
  isOff: boolean;
  jobs: ReturnType<typeof useResearchJobs>;
  /** Draft and Research share the text of the tab, and research must not lose edited drafts. */
  draftWork: Pick<
    DraftWork,
    "text" | "drafts" | "isSelectionDiscarded" | "start" | "status" | "adjusting"
  >;
  /** What is stored has changed, or must be read again. */
  onStored: () => void;
}>;

const errorOf = (job: JobState): AppError | null => (job.status === "error" ? job.error : null);
const isAboutEdits = (error: AppError | null) => error?.reason === "edited_drafts";
const isAboutNotice = (error: AppError | null) =>
  error?.code === "policy" && error.reason === "notice_needed";

/** The text of the tab, as far as research uses it. */
function textFor({ text }: Options["draftWork"], isMissing: boolean) {
  const { fields, source } = text;
  const hasOnlyComment = fields.post === "" && text.isWithoutPost;
  const name = hasOnlyComment ? "target" : "post";
  return {
    ...{ name, value: fields[name], source, isMissing },
    ...{ origin: text.origin, isChanged: text.isChanged, isShortened: text.isShortened },
    change: (value: string) => text.change({ [name]: value }),
  } as const;
}

/** Tells the panel that the store has changed. */
function useStoredAfter(state: JobState, onStored: () => void) {
  const hasChanged = state.status === "done" || isAboutEdits(errorOf(state));
  useEffect(() => {
    if (hasChanged) onStored();
  }, [hasChanged, onStored]);
}

type Sent = Readonly<{ source: PostContext; request: Request; seen: Workspace | null }>;

/** Sends, and remembers what was sent. */
function useSending(options: Options) {
  const { jobs, tabId, destination, workspace, budget, draftWork } = options;
  const [sent, setSent] = useState<Sent | null>(null);
  const [checked, setChecked] = useState<Check | null>(null);
  const base = { tabId, destinationId: destination.destinationId };
  const send = (request: Request) => {
    if (request.kind === "check") {
      const { researchId, claimId } = request;
      setChecked(request);
      jobs.one.start({ ...base, kind: "check-claim", researchId, claimId });
      return;
    }
    const source = withinContract(draftWork.text.source);
    const { mode, replaces } = request;
    draftWork.drafts.saveNow();
    setSent({ source, request, seen: workspace });
    jobs.whole.start({
      ...{ ...base, kind: "research", mode, source },
      isPartKnown: fitResearchWithin(source, budget)?.isPartial ?? false,
      ...(replaces !== undefined && { replaces }),
    });
  };
  return { sent, checked, send };
}

/** What must be answered before something is sent. */
type Question = Readonly<{ kind: "edits" }> | Readonly<{ kind: "notice"; request: Request }>;
/** The notice is about one service. */
type Asked = Question & Readonly<{ service: SearchingService | null }>;

type Accepting =
  Readonly<{ status: "idle" | "busy" }> | Readonly<{ status: "failed"; error: AppError }>;

/** Records that the user has read about this service, and nothing else (R-014). */
function useAccepting() {
  const [state, setState] = useState<Accepting>({ status: "idle" });
  const accept = async (service: SearchingService): Promise<boolean> => {
    setState({ status: "busy" });
    const answer = await ask("settings.accept-search-notice", { service });
    setState(answer.ok ? { status: "idle" } : { status: "failed", error: answer.error });
    return answer.ok;
  };
  return { state, accept, clear: () => setState({ status: "idle" }) };
}

type Sending = ReturnType<typeof useSending>;

/** The questions, and the last errors until the user has dealt with them. */
function useQuestions({ jobs, draftWork, search }: Options, { sent, checked }: Sending) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const [solved, setSolved] = useState<readonly (AppError | null)[]>([]);
  const [isMissing, setMissing] = useState(false);
  const accepting = useAccepting();
  const errors = [errorOf(jobs.whole.state), errorOf(jobs.one.state)];
  const [open = null, openCheck = null] = errors.map((one) => (solved.includes(one) ? null : one));
  // The worker may know of edits or of a changed service before this screen does.
  const refused = isAboutNotice(open) ? sent?.request : isAboutNotice(openCheck) ? checked : null;
  const hasEdits = isAboutEdits(open) && draftWork.drafts.set !== null;
  const fromWorker: Question | null = refused
    ? { kind: "notice", request: refused }
    : hasEdits
      ? { kind: "edits" }
      : null;
  const isOutdated = (one: Question | null, service = search.service) =>
    one?.kind === "notice" && (service === null || service !== search.service);
  const [mine, theirs] = [
    isOutdated(asked, asked?.service) ? null : asked,
    isOutdated(fromWorker) ? null : fromWorker,
  ];
  const failed = accepting.state.status === "failed" ? accepting.state.error : null;
  const close = () => {
    setAsked(null);
    setSolved(errors);
  };
  return {
    ...{ accepting, isMissing, setMissing, close },
    ask: (one: Question) => setAsked({ ...one, service: search.service }),
    /** The notice has gone because the search has changed. */
    isOutdated: asked !== null && mine === null,
    question: jobs.isRunning || jobs.isChecking ? null : (mine ?? theirs),
    error: failed ?? (isAboutNotice(open) || isAboutEdits(open) ? null : open),
    /** The user has removed the cause, or tries again. */
    solve: () => {
      setSolved(errors);
      accepting.clear();
    },
  };
}

/** Drafts for another text go when this one is researched. */
const wouldLoseEdits = ({ drafts, text }: Options["draftWork"]): boolean =>
  drafts.hasEdits && drafts.set !== null && !isSameText(drafts.set.source, text.source);

/** From a press to a request, with the questions between them. */
function useAsking(options: Options, sending: Sending) {
  const { search, isOff, jobs, draftWork } = options;
  const { set } = draftWork.drafts;
  const { accepting, ask, close, setMissing, solve, ...shown } = useQuestions(options, sending);
  const mode = search.source === "none" ? "claims-only" : "search";

  /** `isKnown`: the user has just read the notice, or wants no search. */
  const go = (request: Request, isKnown = false): "sent" | "asking" => {
    solve();
    const isSearch = request.kind === "check" || request.mode === "search";
    if (isSearch && !isKnown && search.needsNotice) {
      ask({ kind: "notice", request });
      return "asking";
    }
    close();
    sending.send(request);
    return "sent";
  };
  const start = (): "sent" | "asking" | "missing" | "off" => {
    if (isOff || jobs.isChecking) return "off";
    const { text, target } = draftWork.text.source;
    const { name } = textFor(draftWork, false);
    const hasNoText = ((name === "post" ? text : target?.text) ?? "").trim() === "";
    setMissing(hasNoText);
    if (hasNoText) return "missing";
    if (!wouldLoseEdits(draftWork)) return go({ kind: "research", mode });
    ask({ kind: "edits" });
    return "asking";
  };
  return {
    ...{ ...shown, start, go },
    isAccepting: accepting.state.status === "busy",
    accept: async (request: Request): Promise<boolean> => {
      if (!search.service) return false;
      const isAccepted = await accepting.accept(search.service);
      // If not, the reason stands in place of the notice, which may name the wrong service now.
      if (isAccepted) go(request, true);
      else close();
      return isAccepted;
    },
    giveUpDrafts: () => go({ kind: "research", mode, ...(set && { replaces: set.setId }) }),
    leave: close,
    settle: () => {
      setMissing(false);
      solve();
    },
  };
}

/** What stands below the text, and if the text is folded because the result is about it. */
function useShown(options: Options, sent: Sent | null, hasError: boolean) {
  const { jobs, draftWork, workspace } = options;
  const { state, findings } = jobs.whole;
  /** The result, or the run, for which the user has opened the text. */
  const [openedFor, setOpenedFor] = useState<Sent | string | null>(null);
  const fromJob = newResult(state, sent?.source ?? null);
  /** The last result of this screen that the store has had. */
  const [arrived, setArrived] = useState<string | null>(null);
  const jobId = fromJob?.research.researchId ?? null;
  const hasArrived = jobId !== null && jobId === arrived;
  if (jobId !== null && !hasArrived && workspace?.research?.researchId === jobId) {
    setArrived(jobId);
  }
  const result = shownResult(workspace, fromJob, { seen: sent?.seen ?? null, hasArrived });
  const shown = result && withChecked(result, jobs.one.state);
  const isCancelled = state.status === "cancelled";
  const place = jobs.isRunning ? sent : (shown?.research.researchId ?? null);
  const isOwn = shown !== null && isSameText(shown.source, draftWork.text.source);
  const { summary, claims } = findings;
  return {
    ...{ shown, findings },
    isFolded: (jobs.isRunning || (isOwn && !hasError && !isCancelled)) && openedFor !== place,
    unfold: () => setOpenedFor(place),
    stopped:
      isCancelled && sent && summary
        ? { ...summary, claims: inTextOrder(claims, sent.source) }
        : null,
  };
}

/**
 * Research for one browser tab. Keep it mounted while the user looks at something else: leaving it
 * ends a running job.
 */
export function useResearchWork(options: Options) {
  const { jobs, draftWork, search, onStored, isOff } = options;
  const { whole, one } = jobs;
  useStoredAfter(whole.state, onStored);
  useStoredAfter(one.state, onStored);
  const sending = useSending(options);
  const { isMissing, settle, ...asking } = useAsking(options, sending);
  const shown = useShown(options, sending.sent, asking.error !== null);
  const text = textFor(draftWork, isMissing);
  return {
    ...asking,
    ...shown,
    ...{ isOff, search, settle, job: whole.state },
    text: {
      ...text,
      change: (value: string) => {
        text.change(value);
        settle();
      },
    },
    isPartial: fitResearchWithin(text.source, options.budget)?.isPartial ?? false,
    /** The last selection came from a page with private messages, and was not kept. */
    isSelectionDiscarded: draftWork.isSelectionDiscarded,
    /** Text that came while the user was writing. */
    newText: draftWork.text.newText,
    isRunning: jobs.isRunning,
    cancel: whole.cancel,
    /** FR-27: drafts from claims of the result that is shown. */
    drafter: drafterFor(options),
    /** The check of one claim. */
    one: {
      ...{ claimId: sending.checked?.claimId ?? null, state: one.state, cancel: one.cancel },
      start: (researchId: string, claimId: string) =>
        asking.go({ kind: "check", researchId, claimId }),
    },
  };
}

export type ResearchWork = ReturnType<typeof useResearchWork>;
