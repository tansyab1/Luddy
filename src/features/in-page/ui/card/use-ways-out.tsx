import { type ReactNode, useState } from "react";
import { inPage } from "@/shared/i18n/en/in-page";
import { ask } from "@/shared/messaging/client";
import type { PostContext, RequestFrom } from "@/shared/messaging/contracts";
import { FieldError } from "@/shared/ui/field";

export type SetupRoute = RequestFrom<"page", "page.open-setup">["route"];
export type WaysOut = Readonly<{
  openSetup: (route: SetupRoute) => void;
  /** Call it in the click itself: Chrome opens the panel only then. */
  openPanel: (source: PostContext) => void;
  /** To stand below the buttons that use these ways. */
  failure: ReactNode;
}>;

/** The card cannot open Luddy's own pages. The worker does it, a few times a minute at most. */
export function useWaysOut(): WaysOut {
  const [hasFailed, setFailed] = useState(false);
  const follow = async (answer: Promise<Readonly<{ ok: boolean }>>) => {
    setFailed(false);
    setFailed(!(await answer).ok);
  };
  return {
    openSetup: (route) => void follow(ask("page.open-setup", { route })),
    openPanel: (source) => void follow(ask("page.open-panel", { tab: "draft", source })),
    failure: hasFailed && (
      <FieldError id="luddy-not-opened" isAlert>
        {inPage.card.notOpened}
      </FieldError>
    ),
  };
}
