import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import { hrefOf } from "@/shared/config/routes";
import { AppFailure } from "@/shared/messaging/errors";
import type { FeatureWorker } from "@/shared/messaging/gate";

const now = () => new Date().toISOString();

export const consentWorker: FeatureWorker = ({ state, events }) => {
  // Two subscribers, so that a failure of one does not stop the other.
  events.subscribe("extension.installed", () => state.recordInstall(now()));
  events.subscribe("extension.installed", async () => {
    await chrome.tabs.create({ url: chrome.runtime.getURL(`/app.html${hrefOf("consent")}`) });
  });

  return {
    "consent.agree": async ({ message: { disclosureVersion } }) => {
      // A page that was open during an update may still show the old points.
      if (disclosureVersion !== DISCLOSURE_VERSION) {
        throw new AppFailure({ code: "E9", reason: "disclosure_outdated" });
      }
      await state.saveConsent({ version: disclosureVersion, agreedAt: now() });
      return {};
    },
  };
};
