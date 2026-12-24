import { syncTriggerScript } from "@/features/in-page/application/trigger-registration";
import { removeAccess } from "@/features/providers/infrastructure/host-access";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { LINKEDIN_ACCESS, LINKEDIN_ORIGIN } from "@/shared/config/linkedin-access";
import { AppFailure } from "@/shared/messaging/errors";
import type { FeatureWorker } from "@/shared/messaging/gate";

export const modeWorker: FeatureWorker = ({ state }) => ({
  "mode.set": async ({ message: { mode } }) => {
    if (mode === "in-page") {
      if (!HAS_IN_PAGE) throw new AppFailure({ code: "policy", reason: "mode_off" });
      // The page has asked for it. What counts is what Chrome has given.
      if (!(await chrome.permissions.contains(LINKEDIN_ACCESS))) {
        throw new AppFailure({ code: "E13", reason: "no_access" });
      }
    }
    // Storing also tells the pages. That needs the access, so it is given up last.
    await state.updateSettings({ mode });
    if (HAS_IN_PAGE) {
      await syncTriggerScript(state);
      if (mode === "side-panel") await removeAccess(LINKEDIN_ORIGIN);
    }
    return {};
  },
});
