import { useEffect, useRef } from "react";
import { useRuns } from "@/features/providers/ui/use-connection";
import { ask } from "@/shared/messaging/client";
import type { SecretInfo } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { useJob } from "@/shared/messaging/use-job";
import { type ServiceDescription, serviceTestDestinationId } from "../domain/search-service";

export type ServiceTest =
  | Readonly<{ status: "idle" }>
  /** Chrome asks the user for access. */
  | Readonly<{ status: "asking" }>
  | Readonly<{ status: "testing" }>
  | Readonly<{ status: "cancelled" }>
  | Readonly<{ status: "failed"; error: AppError }>
  | Readonly<{ status: "connected" }>;

type Input = Readonly<{
  /** Null: the key that the worker has is used. */
  key: Readonly<{ value: string; keyMode: SecretInfo["keyMode"] }> | null;
  onKeySaved: () => void;
  /** Chrome's answer to a request that the click itself has made. */
  access: Promise<boolean>;
}>;

const IDLE: ServiceTest = { status: "idle" };

/** Saves the key of a search service and tests it. The worker takes the source over if it works. */
export function useServiceTest({ id, origin }: ServiceDescription) {
  const { state: job, start, cancel } = useJob();
  const { shown: test, begin, showLater } = useRuns<ServiceTest>(IDLE);
  const isOwn = useRef(false);

  const stop = (next: ServiceTest) => {
    isOwn.current = false;
    cancel();
    begin(next);
  };
  useEffect(() => {
    if (!isOwn.current || (job.status !== "done" && job.status !== "error")) return;
    isOwn.current = false;
    showLater()(
      job.status === "done" ? { status: "connected" } : { status: "failed", error: job.error },
    );
  }, [job, showLater]);

  const run = async ({ key, onKeySaved, access }: Input) => {
    stop({ status: "asking" });
    const show = showLater();
    if (!(await access.catch(() => false))) {
      show({ status: "failed", error: { code: "E13", reason: "no_access" } });
      return;
    }
    if (!show({ status: "testing" })) return;
    if (key) {
      const saved = await ask("secret.set", { id: `search:${id}`, ...key, baseUrl: origin });
      if (!saved.ok) {
        show({ status: "failed", error: saved.error });
        return;
      }
      if (!show(null)) return;
      onKeySaved();
    }
    isOwn.current = true;
    start({ kind: "test", target: id, destinationId: serviceTestDestinationId(id) });
  };
  return {
    test,
    run,
    cancel: () => stop({ status: "cancelled" }),
    /** The result is about another key now. */
    reset: () => stop(IDLE),
  };
}
