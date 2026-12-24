/**
 * The only script that runs in LinkedIn's page before the user activates Luddy, and only in in-page
 * mode. It has at most 25 KB, so there is no framework in here (NFR-1).
 */
import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { linkedInAdapter } from "@/features/in-page/infrastructure/linkedin/adapter";
import { startTriggers } from "@/features/in-page/ui/trigger/triggers";
import { ask, onStateChanged } from "@/shared/messaging/client";

declare global {
  var luddyTriggers: { stop: () => void } | undefined;
}

/**
 * The worker refuses by policy without consent, in the other mode and on private pages (AC-002a).
 * Any other refusal is about what the card would show, not about the trigger.
 */
async function mayRun(): Promise<boolean> {
  const answer = await ask("page.view-state", {});
  if (answer.ok) return true;
  const { code, reason } = answer.error;
  return code !== "policy" && reason !== "worker_unavailable";
}

export default defineUnlistedScript(() => {
  if (window.top !== window) return;
  // Started twice, for example by a second registration: the later one takes over.
  globalThis.luddyTriggers?.stop();
  const triggers = startTriggers({
    adapter: linkedInAdapter,
    mayRun,
    // T-061 opens the card here.
    onToggle: () => undefined,
    isCurrent: () => Boolean(chrome.runtime?.id),
  });
  const stopListening = onStateChanged(triggers.refresh);
  globalThis.luddyTriggers = {
    stop: () => {
      stopListening();
      triggers.stop();
    },
  };
});
