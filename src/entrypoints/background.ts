import { defineBackground } from "wxt/utils/define-background";
import { consentWorker } from "@/features/consent/worker";
import { draftingWorker } from "@/features/drafting/worker";
import { inPageWorker } from "@/features/in-page/worker";
import { modeWorker } from "@/features/mode/worker";
import { panelWorker } from "@/features/panel/worker";
import { privacyDataWorker } from "@/features/privacy-data/worker";
import { providersWorker } from "@/features/providers/worker";
import { researchWorker } from "@/features/research/worker";
import { usageWorker } from "@/features/usage/worker";
import { voiceWorker } from "@/features/voice/worker";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { createLogger } from "@/shared/lib/logger";
import { createBroadcast } from "@/shared/messaging/broadcast";
import { createGate, joinHandlers, type WorkerServices } from "@/shared/messaging/gate";
import { createWorkerEvents } from "@/shared/messaging/worker-events";
import { createSessionStore } from "@/shared/storage/session-store";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";

const FEATURES = [
  consentWorker,
  modeWorker,
  providersWorker,
  draftingWorker,
  researchWorker,
  panelWorker,
  voiceWorker,
  usageWorker,
  privacyDataWorker,
  inPageWorker,
];

/**
 * Wiring only. Chrome ends this worker when it is idle and starts it again for the next event, so
 * every listener is registered before anything is waited for, and nothing is remembered here.
 */
export default defineBackground(() => {
  const onWrite = createBroadcast({ api: chrome, hasInPage: HAS_IN_PAGE });
  const session = createSessionStore(chrome.storage.session);
  const state = createStateRepository({ onWrite });
  const logger = createLogger({ state, session });
  const services: WorkerServices = {
    state,
    vault: createVault({ session: chrome.storage.session, onWrite }),
    session,
    events: createWorkerEvents(() => void logger.log({ event: "subscriber_failed" })),
    logger,
  };
  const gate = createGate({
    ...services,
    extensionId: chrome.runtime.id,
    hasInPage: HAS_IN_PAGE,
    openPanel: (tabId) => chrome.sidePanel.open({ tabId }),
    handlers: joinHandlers(FEATURES.map((feature) => feature(services))),
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    void gate.answer(message, sender).then(sendResponse);
    // Chrome keeps the channel open for the answer.
    return true;
  });
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === "install") void services.events.publish({ type: "extension.installed" });
  });
});
