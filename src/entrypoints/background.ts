import { defineBackground } from "wxt/utils/define-background";
import { consentWorker } from "@/features/consent/worker";
import { draftingJobs, draftingWorker } from "@/features/drafting/worker";
import { inPageWorker } from "@/features/in-page/worker";
import { modeWorker } from "@/features/mode/worker";
import { createSelectionMenu, registerSelectionMenu } from "@/features/panel/selection";
import { panelWorker } from "@/features/panel/worker";
import { privacyDataWorker } from "@/features/privacy-data/worker";
import { currentDestination, providersJobs, providersWorker } from "@/features/providers/worker";
import { researchJobs, researchWorker } from "@/features/research/worker";
import { usageWorker } from "@/features/usage/worker";
import { voiceWorker } from "@/features/voice/worker";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { createLogger } from "@/shared/lib/logger";
import { createBroadcast } from "@/shared/messaging/broadcast";
import { createGate, joinHandlers, type WorkerServices } from "@/shared/messaging/gate";
import { createJobRunner, joinJobs } from "@/shared/messaging/jobs";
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
const FEATURE_JOBS = [providersJobs, draftingJobs, researchJobs];

/**
 * Wiring only. Chrome ends this worker when it is idle and starts it again for the next event, so
 * every listener is registered before anything is waited for, and nothing is remembered here.
 */
export default defineBackground(() => {
  const broadcast = createBroadcast({ api: chrome, hasInPage: HAS_IN_PAGE });
  /** A write may have taken consent back or changed the mode, so running jobs are checked too. */
  const onWrite = async () => {
    await Promise.all([broadcast(), jobs.recheck()]);
  };
  const session = createSessionStore(chrome.storage.session, { onIncoming: broadcast });
  const state = createStateRepository({ onWrite });
  const logger = createLogger({ state, session });
  const services: WorkerServices = {
    state,
    vault: createVault({ session: chrome.storage.session, onWrite }),
    session,
    events: createWorkerEvents(() => void logger.log({ event: "subscriber_failed" })),
    logger,
  };
  const openPanel = (tabId: number) => chrome.sidePanel.open({ tabId });
  const gate = createGate({
    ...services,
    extensionId: chrome.runtime.id,
    hasInPage: HAS_IN_PAGE,
    openPanel,
    handlers: joinHandlers(FEATURES.map((feature) => feature(services))),
  });

  const jobs = createJobRunner({
    gate,
    destinationOf: currentDestination(services),
    handlers: joinJobs(FEATURE_JOBS.map((feature) => feature(services))),
    events: services.events,
    logger,
  });

  // For the toolbar button and the shortcut. Without it the panel still opens from Chrome's menu.
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => undefined);
  chrome.runtime.onConnect.addListener(jobs.accept);
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    void gate.answer(message, sender).then(sendResponse);
    // Chrome keeps the channel open for the answer.
    return true;
  });
  const useText = createSelectionMenu({ ...services, openPanel, hasInPage: HAS_IN_PAGE });
  chrome.contextMenus.onClicked.addListener((click, tab) => void useText(click, tab));
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    // Chrome keeps the item while the worker sleeps, but not over an update.
    registerSelectionMenu();
    if (reason === "install") void services.events.publish({ type: "extension.installed" });
  });
});
