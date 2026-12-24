import { useCallback, useEffect, useRef, useState } from "react";
import { ask } from "@/shared/messaging/client";
import type { Destination, RequestFrom } from "@/shared/messaging/contracts";
import type { AppError, ProviderType } from "@/shared/messaging/errors";
import { type JobState, useJob } from "@/shared/messaging/use-job";

export type Connection =
  | Readonly<{ status: "idle" }>
  /** Chrome asks the user for access. */
  | Readonly<{ status: "asking" }>
  | Readonly<{ status: "testing" }>
  | Readonly<{ status: "cancelled" }>
  | Readonly<{ status: "not-saved" }>
  | Readonly<{ status: "failed"; error: AppError }>
  | Readonly<{ status: "connected"; destination: Destination }>;

type Input = Readonly<{
  provider: ProviderType;
  model: string;
  baseUrl: string;
  /** Null: the saved key is used. */
  key: Pick<RequestFrom<"app", "secret.set">, "value" | "keyMode"> | null;
  onKeySaved: () => void;
  /** The provider becomes the active one if the test works. */
  isForUse: boolean;
}>;

const IDLE: Connection = { status: "idle" };
const NOT_SAVED: Connection = { status: "not-saved" };
const failure = (error: AppError): Connection =>
  error.code === "policy" ? { status: "failed", error } : NOT_SAVED;

/** Saves the provider, then its key. Gives the destination to test, or what to show instead. */
async function save(input: Input, isWanted: () => boolean): Promise<Destination | Connection> {
  const { provider, model, baseUrl, key, onKeySaved } = input;
  const saved = await ask("settings.save-provider", { provider, model, baseUrl });
  if (!saved.ok) return failure(saved.error);
  if (!saved.data.destination) return NOT_SAVED;
  if (key && isWanted()) {
    const stored = await ask("secret.set", { id: `provider:${provider}`, ...key, baseUrl });
    if (!stored.ok) return failure(stored.error);
    onKeySaved();
  }
  return saved.data.destination;
}

type Tested = Readonly<{
  provider: ProviderType;
  destination: Destination;
  isForUse: boolean;
}>;

/** What comes after the test. Only a provider that answered can become the active one. */
async function resultOf(job: JobState, tested: Tested): Promise<Connection> {
  const { provider, destination, isForUse } = tested;
  if (job.status === "error") return { status: "failed", error: job.error };
  if (!isForUse) return { status: "connected", destination };
  const used = await ask("settings.use-provider", { provider });
  return used.ok ? { status: "connected", destination } : failure(used.error);
}

/**
 * What is shown, and which run may still change it. A run ends when the user stops it, starts
 * another one or leaves, and a late answer of an earlier one then changes nothing.
 */
export function useRuns<Shown>(idle: Shown) {
  const [shown, setShown] = useState<Shown>(idle);
  const run = useRef(0);
  useEffect(
    () => () => {
      run.current += 1;
    },
    [],
  );
  const begin = (next: Shown) => {
    run.current += 1;
    setShown(next);
  };
  /** Gives a function that shows the next state. False: this run has ended. */
  const showLater = useCallback(() => {
    const current = run.current;
    return (next: Shown | null) => {
      if (run.current !== current) return false;
      if (next) setShown(next);
      return true;
    };
  }, []);
  return { shown, begin, showLater };
}

/** From the click on "Test connection" to an active provider, one step after the other. */
export function useConnection() {
  const { state: job, start: startJob, cancel: cancelJob } = useJob();
  const { shown: connection, begin, showLater } = useRuns<Connection>(IDLE);
  const tested = useRef<Tested | null>(null);

  const stop = (next: Connection) => {
    tested.current = null;
    cancelJob();
    begin(next);
  };
  useEffect(() => {
    const own = tested.current;
    if (!own || (job.status !== "done" && job.status !== "error")) return;
    tested.current = null;
    void resultOf(job, own).then(showLater());
  }, [job, showLater]);

  /** `access` is Chrome's answer to a request that the click itself has made. */
  const connect = async (input: Input, access: Promise<boolean>) => {
    stop({ status: "asking" });
    const show = showLater();
    const { provider, isForUse } = input;
    if (!(await access.catch(() => false))) {
      show({ status: "failed", error: { code: "E13", reason: "no_access", provider } });
      return;
    }
    if (!show({ status: "testing" })) return;
    const saved = await save(input, () => show(null));
    if ("status" in saved) {
      show(saved);
      return;
    }
    if (!show(null)) return;
    tested.current = { provider, destination: saved, isForUse };
    startJob({ kind: "test", target: provider, destinationId: saved.destinationId });
  };

  return {
    connection,
    connect,
    cancel: () => stop({ status: "cancelled" }),
    /** For a change of what was tested. */
    reset: () => stop(IDLE),
  };
}
