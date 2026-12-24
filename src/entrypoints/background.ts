import { defineBackground } from "wxt/utils/define-background";
import { consentWorker } from "@/features/consent/worker";
import { draftingJobs, draftingWorker } from "@/features/drafting/worker";
import {
  syncTriggerScript,
  watchAccess,
} from "@/features/in-page/application/trigger-registration";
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
import { LINKEDIN_ACCESS } from "@/shared/config/linkedin-access";
import { createLogger } from "@/shared/lib/logger";
import { createBroadcast } from "@/shared/messaging/broadcast";
import { createGate, joinHandlers, type WorkerServices } from "@/shared/messaging/gate";
import { createJobRunner, joinJobs } from "@/shared/messaging/jobs";
import { createWorkerEvents } from "@/shared/messaging/worker-events";
import { guardedArea } from "@/shared/storage/session-area";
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

/** If it fails, the next start or change tries again. Until then the trigger hides itself. */
const followSettings = ({ state, logger }: WorkerServices) =>
  void syncTriggerScript(state).catch(() => logger.log({ event: "subscriber_failed" }));

function watchInPage(services: WorkerServices, recheckJobs: () => unknown): void {
  followSettings(services);
  const onChange = createBroadcast({ api: chrome, hasInPage: true, isToEveryTab: true });
  watchAccess(async () => {
    void recheckJobs();
    await onChange();
    followSettings(services);
  });
}

/** For Luddy's own pages only. A card would ask for its destination again at every edit. */
const tellOwnPages = () => createBroadcast({ api: chrome, hasInPage: false })();

type OpenPanel = (tabId: number) => Promise<void>;

function watchPanelAndInstall(services: WorkerServices, openPanel: OpenPanel): void {
  // For the toolbar button and the shortcut. Without it the panel still opens from Chrome's menu.
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => undefined);
  const useText = createSelectionMenu({ ...services, openPanel, hasInPage: HAS_IN_PAGE });
  chrome.contextMenus.onClicked.addListener((click, tab) => void useText(click, tab));
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    // Chrome keeps the item while the worker sleeps, but not over an update.
    registerSelectionMenu();
    if (reason === "install") void services.events.publish({ type: "extension.installed" });
  });
}

/**
 * Wiring only. Chrome ends this worker when it is idle and starts it again for the next event, so
 * every listener is registered before anything is waited for, and nothing is remembered here.
 */
export default defineBackground(() => {
  const broadcast = createBroadcast({ api: chrome, hasInPage: HAS_IN_PAGE });
  /**
   * Running jobs are checked too. Nobody waits for that: it can ask Ollama. The pages learn of the
   * change before the trigger script goes.
   */
  const onWrite = async () => {
    void jobs.recheck();
    await broadcast();
    if (HAS_IN_PAGE) followSettings(services);
  };
  const sessionArea = guardedArea(chrome.storage.session);
  const session = createSessionStore(sessionArea, { onIncoming: broadcast });
  const state = createStateRepository({ onWrite, onCount: tellOwnPages });
  const logger = createLogger({ state, session });
  const services: WorkerServices = {
    state,
    vault: createVault({ session: sessionArea, onWrite }),
    ...{ session, sessionArea },
    events: createWorkerEvents(() => void logger.log({ event: "subscriber_failed" })),
    logger,
  };
  services.events.subscribe("work.changed", tellOwnPages);
  const openPanel = (tabId: number) => chrome.sidePanel.open({ tabId });
  const gate = createGate({
    ...services,
    extensionId: chrome.runtime.id,
    hasInPage: HAS_IN_PAGE,
    openPanel,
    hasAccess: () => chrome.permissions.contains(LINKEDIN_ACCESS),
    handlers: joinHandlers(FEATURES.map((feature) => feature(services))),
  });

  const jobs = createJobRunner({
    gate,
    destinationOf: currentDestination(services),
    handlers: joinJobs(FEATURE_JOBS.map((feature) => feature(services))),
    events: services.events,
    logger,
  });

  if (HAS_IN_PAGE) watchInPage(services, jobs.recheck);
  watchPanelAndInstall(services, openPanel);
  chrome.runtime.onConnect.addListener(jobs.accept);
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    void gate.answer(message, sender).then(sendResponse);
    // Chrome keeps the channel open for the answer.
    return true;
  });
});
