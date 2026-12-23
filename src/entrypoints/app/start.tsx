import { useEffect } from "react";
import { firstRoute, hrefOf } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { useWorkerData } from "@/shared/messaging/use-state";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { TextLink } from "@/shared/ui/text-link";

/** For an address without a page: goes on where the user left off. */
export function Start() {
  const state = useWorkerData("state.get", {});
  const next = state.status === "ready" ? firstRoute(state.data) : null;
  useEffect(() => {
    // Not a new entry: Back would lead here and forward again.
    if (next) window.location.replace(hrefOf(next));
  }, [next]);

  if (state.status === "error") {
    return (
      <Alert
        variant="danger"
        actions={
          <>
            <Button size="sm" variant="outline" onClick={state.askAgain}>
              {common.buttons.tryAgain}
            </Button>
            <TextLink href={hrefOf("data")}>{common.buttons.openData}</TextLink>
          </>
        }
      >
        {common.app.cannotRead}
      </Alert>
    );
  }
  return (
    <>
      <p role="status" className="mb-3 text-sm text-muted-foreground">
        {common.loading}
      </p>
      <Skeleton lines={3} />
    </>
  );
}
