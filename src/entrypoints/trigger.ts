/**
 * The only script that runs in LinkedIn's page before the user activates Luddy, and only in in-page
 * mode. It has at most 25 KB, so there is no framework in here (NFR-1).
 */
import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { linkedInAdapter } from "@/features/in-page/infrastructure/linkedin/adapter";
import { createCards } from "@/features/in-page/ui/card/cards";
import { mayRun } from "@/features/in-page/ui/trigger/may-run";
import { startTriggers } from "@/features/in-page/ui/trigger/triggers";
import { ask, onStateChanged } from "@/shared/messaging/client";

declare global {
  var luddyTriggers: { stop: () => void } | undefined;
}

export default defineUnlistedScript(() => {
  if (window.top !== window) return;
  // Started twice, for example by a second registration: the later one takes over.
  // The page can have an element with this ID, which then stands in its place.
  if (typeof globalThis.luddyTriggers?.stop === "function") globalThis.luddyTriggers.stop();
  const isCurrent = () => Boolean(chrome.runtime?.id);
  const activate = async () => (await ask("page.activate", {})).ok;
  const cards = createCards({ adapter: linkedInAdapter, activate, isCurrent });
  const onPage = (page: "supported" | "unrecognised") => void ask("page.report", { page });
  const triggers = startTriggers({ adapter: linkedInAdapter, mayRun, cards, isCurrent, onPage });
  const stopListening = onStateChanged(triggers.refresh);
  globalThis.luddyTriggers = {
    stop: () => {
      stopListening();
      triggers.stop();
      cards.clear();
    },
  };
});
