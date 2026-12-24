import { HAS_GEMINI, HAS_IN_PAGE, SEARCH_SERVICE_IDS } from "@/shared/config/build-parts";
import { storedDestination } from "@/features/providers/application/stored-destination";
import type { ReadModelFact } from "@/features/providers/infrastructure/ollama-model-facts";
import { modelFactReader } from "@/features/providers/worker";
import { publicDestination } from "@/features/providers/domain/destination";
import type { PublicState } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import type { FeatureWorker, WorkerServices } from "@/shared/messaging/gate";

const NO_SEARCH = { source: "none", label: null } as const;

/** What the screens may know. A choice that this build does not have counts as not made (AC-030d). */
async function publicState(
  state: WorkerServices["state"],
  readModelFact: ReadModelFact,
): Promise<PublicState> {
  const [consent, stored] = await Promise.all([state.consentStatus(), state.readSettings()]);
  // Not the same as a new installation: the user must learn that something is wrong.
  if (stored.status === "unreadable") {
    // The panel keeps its work on the screen only if the user has certainly agreed.
    const reason = consent === "given" ? "settings_unreadable" : "settings_and_consent_unreadable";
    throw new AppFailure({ code: "E9", reason });
  }
  const settings = stored.status === "ok" ? stored.value : null;
  const line = await storedDestination({
    state,
    // Without consent Luddy asks nobody anything, not even a program on this computer.
    readModelFact: consent === "given" ? readModelFact : () => Promise.resolve("unknown"),
  });
  const search = line.isReady ? line.search : NO_SEARCH;
  const mode = settings?.mode ?? null;
  return {
    consent,
    mode: mode === "in-page" && !HAS_IN_PAGE ? null : mode,
    // Known once Luddy runs in the page.
    page: "unknown",
    destination: publicDestination(line),
    textBudget: null,
    search: {
      ...search,
      needsNotice: search.source !== "none" && settings?.searchNoticeAcceptedFor !== search.source,
    },
  };
}

export const panelWorker: FeatureWorker = ({ state, session }) => ({
  "state.get": () => publicState(state, modelFactReader()),
  "workspace.get": async ({ message: { tabId } }) => {
    const stored = await session.readWorkspace(tabId);
    // Not the same as an empty tab: the user's drafts may still be there.
    if (stored.status === "unreadable") {
      throw new AppFailure({ code: "E9", reason: "workspace_unreadable" });
    }
    return { workspace: stored.status === "ok" ? stored.value : null };
  },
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
