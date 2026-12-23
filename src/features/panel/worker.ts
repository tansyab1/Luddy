import { HAS_GEMINI, HAS_IN_PAGE, SEARCH_SERVICE_IDS } from "@/shared/config/build-parts";
import type { FeatureWorker } from "@/shared/messaging/gate";

export const panelWorker: FeatureWorker = ({ state }) => ({
  "worker.health": async () => {
    const records = await Promise.all([state.readSettings(), state.readConsent()]);
    return {
      version: chrome.runtime.getManifest().version,
      parts: {
        searchServices: [...SEARCH_SERVICE_IDS],
        gemini: HAS_GEMINI,
        inPage: HAS_IN_PAGE,
      },
      storage: records.some(({ status }) => status === "unreadable") ? "unreadable" : "ok",
    };
  },
});
