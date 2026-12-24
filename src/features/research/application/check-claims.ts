/** Steps 2 and 3 of research: search for a claim, and compare it with what was found (ADR-0006). */
import type { CheckedClaim, ResearchResult } from "@/shared/messaging/contracts";
import { type AppError, AppFailure, type ErrorCode } from "@/shared/messaging/errors";
import type { JobContext } from "@/shared/messaging/jobs";
import { comparisonAnswer } from "../domain/answers";
import { buildRegistry, namesOf } from "../domain/evidence";
import { comparisonRequest } from "../domain/prompt";
import { insufficient, notChecked, type NumberedClaim, verdictOf } from "../domain/verdict";
import type { AskModel } from "./ask-model";
import type { SearchAccess } from "./search-access";

/** Claims that are checked at the same time. A model on this computer does one thing at a time. */
const CLOUD_LANES = 3;
const LOOPBACK_LANES = 1;

/** Counts for the line at the end of the results (RS-17). */
export function createTally() {
  let aiRequests = 0;
  let searches: number | null = 0;
  return {
    countRequest: () => {
      aiRequests += 1;
    },
    /** Null: nobody said how many there were. Then the sum is not known either. */
    countSearches: (count: number | null) => {
      searches = count === null || searches === null ? null : searches + count;
    },
    read: (): ResearchResult["usage"] => ({ aiRequests, searches }),
  };
}
export type Tally = ReturnType<typeof createTally>;

export type CheckTools = Readonly<{
  /** Every request goes through it, with the checks of the runner. */
  send: JobContext["send"];
  ask: AskModel;
  access: SearchAccess;
  tally: Tally;
}>;

type Steps = Readonly<{
  /** The search has ended well. */
  onSearched?: () => void;
  onComparing?: () => void;
}>;

function searchFor(claim: NumberedClaim, { send, access, tally }: CheckTools) {
  const query = { claim: claim.text, query: claim.query };
  return send(async (signal, to) => {
    await access.requireNotice(to);
    if (to.searchSource !== "native") {
      const work = access.search(query, signal, to);
      if (to.searchSource !== "none") tally.countSearches(1);
      return work;
    }
    // One request can hold several searches. Only the provider knows how many.
    tally.countRequest();
    try {
      const evidence = await access.search(query, signal, to);
      tally.countSearches(evidence.searches);
      return evidence;
    } catch (error) {
      tally.countSearches(null);
      throw error;
    }
  });
}

/** One search, and one comparison if the search has found any words. */
export async function checkClaim(
  claim: NumberedClaim,
  tools: CheckTools,
  { onSearched, onComparing }: Steps = {},
): Promise<CheckedClaim> {
  const { send, ask, access, tally } = tools;
  const { pages, summarisedBy } = await searchFor(claim, tools);
  onSearched?.();
  onComparing?.();
  const registry = buildRegistry(pages);
  if (registry.every(({ excerpt }) => excerpt === "")) return insufficient(claim, registry);
  const guarded: JobContext["send"] = (request) =>
    send(async (signal, to) => {
      await access.requireNotice(to);
      return request(signal, to);
    });
  const comparison = await ask(guarded, (contextTokens) => {
    const request = comparisonRequest(claim.text, registry, contextTokens);
    if (!request) throw new AppFailure({ code: "E14", reason: "text_too_long" });
    tally.countRequest();
    return { request, answer: comparisonAnswer(namesOf(registry)) };
  });
  return verdictOf(claim, { registry, summarisedBy }, comparison);
}

/** With these the next request would fail too, and could cost money. */
const LASTING: ReadonlySet<string> = new Set<ErrorCode>([
  ...(["E1", "E2", "E3", "E5", "E6", "E7", "E8", "E11", "E13"] as const),
]);
const errorOf = (error: unknown) => (error instanceof AppFailure ? error.error : null);
/** Also a request that was refused as such, for example if the account has no web search. */
const isLasting = (error: AppError | null) =>
  error !== null && (LASTING.has(error.code) || error.reason === "unexpected_status");

type AllOptions = Readonly<{
  claims: readonly NumberedClaim[];
  isLoopback: boolean;
  tools: CheckTools;
  /** `signal` ends the whole job. */
  context: Pick<JobContext, "signal" | "report">;
  /** Ends only the checks, a little earlier, so that finished claims can still be stored. */
  deadline: AbortSignal;
}>;

/** Checks one claim after the other, in several lanes, and remembers how it went. */
function createLanes({ claims, tools, context, deadline }: AllOptions) {
  const { signal, report } = context;
  const finished = new Map<string, CheckedClaim>();
  let isStopped = false;
  let hasFailedSearch = false;
  let compared = 0;
  let next = 0;
  const onComparing = () => {
    compared += 1;
    report({ type: "progress", step: "comparing", done: compared, total: claims.length });
  };

  const check = async (claim: NumberedClaim, onSearched?: () => void) => {
    let isSearched = false;
    const steps = {
      onSearched: () => {
        isSearched = true;
        onSearched?.();
      },
      onComparing,
    };
    try {
      const checked = await checkClaim(claim, tools, steps);
      finished.set(claim.claimId, checked);
      report({ type: "claim", claim: checked });
    } catch (cause) {
      const error = errorOf(cause);
      const isEnd = signal.aborted || error?.code === "policy";
      if (isEnd || deadline.aborted || isLasting(error)) isStopped = true;
      signal.throwIfAborted();
      if (isEnd) throw cause;
      if (!isSearched && error?.code !== "E4") hasFailedSearch = true;
    }
  };
  /** `onSearched` is called once the first search of this lane is over, well or not. */
  const run = async (onSearched?: () => void): Promise<void> => {
    const claim = isStopped ? undefined : claims[next];
    next += 1;
    if (claim) await check(claim, onSearched).finally(onSearched);
    if (claim) return run();
  };
  return {
    run,
    result: () => ({
      claims: claims.map((claim) => finished.get(claim.claimId) ?? notChecked(claim)),
      /** Nothing could be checked, and a search was the reason. */
      hasSearchFailed: hasFailedSearch && finished.size === 0,
    }),
  };
}

/**
 * Checks the claims side by side. The first search goes alone: if it shows that searching does not
 * work, no second one is tried (AC-014d). A claim that fails is "Not checked"; the others go on.
 */
export async function checkClaims(options: AllOptions) {
  options.context.report({ type: "progress", step: "searching" });
  const lanes = createLanes(options);
  let onSearched = () => {};
  const firstSearch = new Promise<void>((resolve) => {
    onSearched = resolve;
  });
  const laneCount = options.isLoopback ? LOOPBACK_LANES : CLOUD_LANES;
  await Promise.all([
    lanes.run(onSearched),
    ...Array.from({ length: laneCount - 1 }, () => firstSearch.then(() => lanes.run())),
  ]);
  return lanes.result();
}
