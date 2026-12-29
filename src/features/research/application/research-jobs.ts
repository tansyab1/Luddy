/** Research as a job (FR-11 to FR-15, ADR-0006). Only the side panel can start it. */
import { timeLimit } from "@/shared/config/time-limits";
import type { PostContext, ResearchResult } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import type { JobContext, JobHandlers } from "@/shared/messaging/jobs";
import { type Analysis, analysisAnswer } from "../domain/answers";
import { analysisRequest } from "../domain/prompt";
import { fitResearchText } from "../domain/research-text";
import { notVerified, type NumberedClaim } from "../domain/verdict";
import { type AskModel, createAskModel, type ModelAccess, notAvailable } from "./ask-model";
import { checkClaim, checkClaims, createTally, type Tally } from "./check-claims";
import {
  readWorkspace,
  type ResearchSession,
  saveResearch,
  unknownClaim,
  waitingClaim,
  withCheckedClaim,
  workspaceFor,
} from "./research-store";
import { createSearchAccess, type SearchAccess, type SearchOptions } from "./search-access";

type Options = ModelAccess & SearchOptions & Readonly<{ session: ResearchSession }>;
/** `Omit` for each member of a union. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

type Question = Readonly<{
  source: PostContext;
  mode: "search" | "claims-only";
  isPartKnown?: boolean | undefined;
  tally: Tally;
}>;
/** Step 1: what the text says. */
type Reading = Readonly<{
  analysis: Analysis;
  claims: readonly NumberedClaim[];
  isPart: boolean;
  /** A search was asked for, and there is a source for it. */
  isSearched: boolean;
  isLoopback: boolean;
}>;

/**
 * One request for summary, claims and opinions. If a part of the text must be left out and the screen
 * has not said so, nothing is sent (R-031).
 */
async function read(
  { ask, access }: Pick<Tools, "ask" | "access">,
  { send, report }: JobContext,
  { source, mode, isPartKnown = false, tally }: Question,
): Promise<Reading> {
  report({ type: "progress", step: "reading" });
  let place = { isPart: false, isSearched: false, isLoopback: false };
  const guarded: JobContext["send"] = (request) =>
    send(async (signal, to) => {
      if (mode === "search") await access.requireNotice(to);
      const isSearched = mode === "search" && to.searchSource !== "none";
      place = { ...place, isSearched, isLoopback: to.isLoopback };
      return request(signal, to);
    });
  const analysis = await ask(guarded, (contextTokens) => {
    const fit = fitResearchText(source, contextTokens);
    if (!fit || (fit.isPartial && !isPartKnown)) {
      throw new AppFailure({ code: "E14", reason: "text_too_long" });
    }
    place = { ...place, isPart: fit.isPartial || fit.source.isShortened };
    tally.countRequest();
    report({ type: "progress", step: "finding-claims" });
    return { request: analysisRequest(fit.source), answer: analysisAnswer(fit.source.text) };
  });
  const { summary, opinions } = analysis;
  const claims = analysis.claims.map((one) => ({ ...one, claimId: crypto.randomUUID() }));
  report({ type: "summary", summary, opinions, claimCount: claims.length });
  return { analysis, claims, ...place };
}

/** The checks of the claims end this much earlier than the job, so that their results can be kept. */
const CHECKS_SHARE = 0.95;

/** Every request in it also ends with `deadline`, even one that does not listen to its signal. */
const endingWith =
  (send: JobContext["send"], deadline: AbortSignal): JobContext["send"] =>
  (request) => {
    const whenOver = new Promise<never>((_, reject) => {
      const stop = () => reject(new AppFailure({ code: "E4", reason: "time_limit" }));
      if (deadline.aborted) stop();
      else deadline.addEventListener("abort", stop, { once: true });
    });
    const work = send((signal, to) => request(AbortSignal.any([signal, deadline]), to));
    return Promise.race([whenOver, work]);
  };

type Tools = Readonly<{ ask: AskModel; access: SearchAccess; session: ResearchSession }>;
type Findings = DistributiveOmit<
  ResearchResult,
  "researchId" | "summary" | "opinions" | "inputShortened"
>;

const claimsOnly = ({ claims }: Reading, tally: Tally, searchFailed = false) =>
  ({
    mode: "claims-only",
    claims: claims.map(notVerified),
    searchFailed,
    usage: tally.read(),
  }) as const;

/** Steps 2 and 3 for every claim, until `startedAt` is too long ago. */
async function checkAll(
  { ask, access }: Tools,
  context: JobContext,
  { reading, tally, startedAt }: Readonly<{ reading: Reading; tally: Tally; startedAt: number }>,
) {
  const { claims, isLoopback } = reading;
  const deadline = new AbortController();
  const limitMs = CHECKS_SHARE * timeLimit("RESEARCH_JOB_TIMEOUT_MS");
  const timer = setTimeout(
    () => deadline.abort(new AppFailure({ code: "E4", reason: "time_limit" })),
    limitMs - (performance.now() - startedAt),
  );
  try {
    const send = endingWith(context.send, deadline.signal);
    const tools = { send, ask, access, tally };
    return await checkClaims({ claims, isLoopback, tools, context, deadline: deadline.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function findingsOf(
  tools: Tools,
  context: JobContext,
  progress: Readonly<{ reading: Reading; tally: Tally; startedAt: number }>,
): Promise<Findings> {
  const { reading, tally } = progress;
  if (!reading.isSearched) return claimsOnly(reading, tally);
  if (reading.claims.length === 0) return { mode: "search", claims: [], usage: tally.read() };
  const { claims, hasSearchFailed } = await checkAll(tools, context, progress);
  if (hasSearchFailed) return claimsOnly(reading, tally, true);
  return { mode: "search", claims, usage: tally.read() };
}

const createResearch =
  (tools: Tools): NonNullable<JobHandlers["research"]> =>
  async ({ tabId, request }, context) => {
    const startedAt = performance.now();
    const { source, mode, isPartKnown, replaces } = request;
    if (tabId === null) throw notAvailable();
    const { session } = tools;
    workspaceFor(await readWorkspace(session, tabId), { source, replaces });
    const incoming = await session.readIncoming(tabId);
    const tally = createTally();
    const reading = await read(tools, context, { source, mode, isPartKnown, tally });
    const { summary, opinions } = reading.analysis;
    const research: ResearchResult = {
      researchId: crypto.randomUUID(),
      summary,
      opinions,
      inputShortened: reading.isPart,
      ...(await findingsOf(tools, context, { reading, tally, startedAt })),
    };
    await context.store(async () => {
      await saveResearch(session, tabId, { source, research, replaces });
      if (incoming) await session.dropIncoming(tabId, incoming.incomingId);
    });
    return { kind: "research", research };
  };

/** "Check this claim": steps 2 and 3 for one claim that a stored result could not reach. */
const createCheckClaim =
  ({ session, ask, access }: Tools): NonNullable<JobHandlers["check-claim"]> =>
  async ({ tabId, request: { researchId, claimId } }, context) => {
    if (tabId === null) throw notAvailable();
    const waiting = waitingClaim(await readWorkspace(session, tabId), { researchId, claimId });
    if (!waiting) throw unknownClaim();
    const tally = createTally();
    context.report({ type: "progress", step: "searching" });
    const claim = await checkClaim(
      waiting,
      { send: context.send, ask, access, tally },
      { onComparing: () => context.report({ type: "progress", step: "comparing" }) },
    );
    const usage = tally.read();
    const isStored = await context.store(() =>
      session.updateWorkspace(tabId, (current) =>
        withCheckedClaim(current, { researchId, claim, usage }),
      ),
    );
    if (!isStored) throw unknownClaim();
    return { kind: "check-claim", researchId, claim, usage };
  };

export function createResearchJobs({ session, ...options }: Options) {
  const tools = { session, ask: createAskModel(options), access: createSearchAccess(options) };
  return { research: createResearch(tools), "check-claim": createCheckClaim(tools) };
}
