/** Which events count as what (PRD §6). Nothing here, and nothing that is stored, can hold a text. */
import type { WorkerEvent } from "@/shared/messaging/worker-events";
import type { Activation, UsageRecord } from "@/shared/storage/records";

export type CountedEvent = Readonly<Pick<UsageRecord, "event" | "providerType" | "outcome">>;
type Source = Exclude<WorkerEvent, { type: "work.changed" }>;
type FinishedJob = Extract<WorkerEvent, { type: "job.finished" }>;

const DAY_MS = 86_400_000;
const COMPLETED = "completed";

/**
 * Adjusting a draft and checking one more claim (RS-10) are requests about something that is shown
 * already, so they show no new set and no new result. A connection test is no request.
 */
const SHOWN = { draft: "suggestions_shown", research: "research_shown" } as const;

function countsOfJob({ kind, outcome, providerType }: FinishedJob): readonly CountedEvent[] {
  const counted = (event: CountedEvent["event"]): CountedEvent => ({
    event,
    providerType,
    outcome: outcome.toLowerCase(),
  });
  const isCompleted = outcome === COMPLETED;
  if (kind === "test") return isCompleted ? [counted("provider_connected")] : [];
  if (!isCompleted) return [counted("request_failed")];
  const shown = kind === "draft" || kind === "research" ? [counted(SHOWN[kind])] : [];
  return [counted("request_completed"), ...shown];
}

export function countsOf(event: Source): readonly CountedEvent[] {
  const alone = (name: CountedEvent["event"]) => [
    { event: name, providerType: null, outcome: COMPLETED },
  ];
  switch (event.type) {
    case "extension.installed":
      return alone("installed");
    case "draft.used":
      return alone(event.how === "insert" ? "draft_inserted" : "draft_copied");
    case "job.finished":
      return countsOfJob(event);
  }
}

export const isSetShown = ({ kind, outcome }: FinishedJob): boolean =>
  kind === "draft" && outcome === COMPLETED;

type Moment = Readonly<{ now: number; isSetShown: boolean }>;

/** What `activated_within_24h` becomes now. Null: it stays as it is. It is worked out once. */
export function flagOf(activation: Activation, { now, isSetShown }: Moment): "yes" | "no" | null {
  const { installedAt, activatedWithin24h, isFlagDeleted } = activation;
  if (activatedWithin24h !== "unset" || isFlagDeleted || installedAt === null) return null;
  if (now - Date.parse(installedAt) > DAY_MS) return "no";
  return isSetShown ? "yes" : null;
}
