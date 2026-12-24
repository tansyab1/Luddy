/**
 * What parts of the worker tell each other, so that for example usage counting needs no call from
 * drafting. No event has a field for text.
 */
import type { Uuid } from "@/shared/lib/uuid";
import type { JobRequest } from "./contracts";
import type { ErrorCode, PolicyReason, ProviderType } from "./errors";

export type WorkerEvent =
  | Readonly<{ type: "extension.installed" }>
  | Readonly<{
      type: "job.finished";
      kind: JobRequest["kind"];
      outcome: "completed" | "cancelled" | ErrorCode | PolicyReason;
      providerType: ProviderType | null;
    }>
  | Readonly<{ type: "draft.used"; setId: Uuid; how: "insert" | "copy" }>
  /** The page has changed what the panel shows of its tab: drafts, an edit, or the page itself. */
  | Readonly<{ type: "work.changed" }>;

type EventType = WorkerEvent["type"];
type EventOf<Type extends EventType> = Extract<WorkerEvent, { type: Type }>;
type Deliver = (event: WorkerEvent) => Promise<void>;

/** `onFailure` learns that a subscriber failed, but not why: an error can hold text. */
export function createWorkerEvents(onFailure: () => void) {
  let subscribers: readonly Deliver[] = [];
  return {
    /** Call it when the worker starts. Chrome ends the worker at any time, and this list with it. */
    subscribe: <Type extends EventType>(
      type: Type,
      listener: (event: EventOf<Type>) => void | Promise<void>,
    ): void => {
      const isWanted = (event: WorkerEvent): event is EventOf<Type> => event.type === type;
      const deliver: Deliver = async (event) => {
        if (isWanted(event)) await listener(event);
      };
      subscribers = [...subscribers, deliver];
    },
    /** Ends when every subscriber has finished. It never fails. */
    publish: async (event: WorkerEvent): Promise<void> => {
      const deliveries = subscribers.map((deliver) => deliver(event).catch(() => onFailure()));
      await Promise.all(deliveries);
    },
  };
}

export type WorkerEvents = ReturnType<typeof createWorkerEvents>;
