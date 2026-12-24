import { useEffect } from "react";
import { firstRoute, hrefOf } from "@/shared/config/routes";
import { useWorkerData } from "@/shared/messaging/use-state";
import { StateLoading, StateUnreadable } from "@/shared/ui/state-notice";

/** For an address without a page: goes on where the user left off. */
export function Start() {
  const state = useWorkerData("state.get", {});
  const next = state.status === "ready" ? firstRoute(state.data) : null;
  useEffect(() => {
    // Not a new entry: Back would lead here and forward again.
    if (next) window.location.replace(hrefOf(next));
  }, [next]);

  return state.status === "error" ? (
    <StateUnreadable onTryAgain={state.askAgain} />
  ) : (
    <StateLoading />
  );
}
