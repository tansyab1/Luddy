import { HAS_GEMINI, HAS_IN_PAGE, SEARCH_SERVICE_IDS } from "@/shared/config/build-parts";
import { budgetFor } from "@/features/drafting/application/budget-for";
import { activeDestination } from "@/features/providers/application/stored-destination";
import type { ReadModelFact } from "@/features/providers/infrastructure/ollama-model-facts";
import { contextSizeReader, modelFactReader } from "@/features/providers/worker";
import { publicDestination } from "@/features/providers/domain/destination";
import { readVoiceIfPossible } from "@/features/voice/application/voice-for-drafts";
import { sentBytesOf } from "@/shared/lib/text-budget";
import type { PublicState } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import type { FeatureWorker, WorkerServices } from "@/shared/messaging/gate";
import { openPanelWith } from "./open-panel";
import { openSetup } from "./open-setup";
import { pageBeside } from "./page-state";

const NO_SEARCH = { source: "none", service: null, label: null } as const;

type Readers = Readonly<{
  readModelFact: ReadModelFact;
  contextSizeOf: ReturnType<typeof contextSizeReader>;
}>;

/** What the screens may know. A choice that this build does not have counts as not made (AC-030d). */
async function publicState(
  { state, session, vault }: Pick<WorkerServices, "state" | "session" | "vault">,
  tabId: number | null,
  { readModelFact, contextSizeOf }: Readers,
): Promise<PublicState> {
  const [consent, stored] = await Promise.all([state.consentStatus(), state.readSettings()]);
  // Not the same as a new installation: the user must learn that something is wrong.
  if (stored.status === "unreadable") {
    // The panel keeps its work on the screen only if the user has certainly agreed.
    const reason = consent === "given" ? "settings_unreadable" : "settings_and_consent_unreadable";
    throw new AppFailure({ code: "E9", reason });
  }
  const settings = stored.status === "ok" ? stored.value : null;
  const { line, place } = await activeDestination({
    state,
    // Without consent Luddy asks nobody anything, not even a program on this computer.
    readModelFact: consent === "given" ? readModelFact : () => Promise.resolve("unknown"),
  });
  const search = line.isReady ? line.search : NO_SEARCH;
  const mode = settings?.mode ?? null;
  const voice = consent === "given" ? await readVoiceIfPossible(vault) : null;
  const isInPage = consent === "given" && mode === "in-page" && HAS_IN_PAGE;
  return {
    consent,
    mode: mode === "in-page" && !HAS_IN_PAGE ? null : mode,
    page: isInPage && tabId !== null ? await pageBeside(session, tabId) : "unknown",
    destination: publicDestination(line),
    textBudget: consent === "given" && place ? await budgetFor(place, contextSizeOf, voice) : null,
    // The panel must know what fits, but only the app page may have the text (NR-117).
    sampleBytes: (voice?.samples ?? []).map(sentBytesOf),
    search: {
      ...search,
      needsNotice: search.service !== null && settings?.searchNoticeAcceptedFor !== search.service,
    },
  };
}

export const panelWorker: FeatureWorker = ({ state, session, vault, events }) => ({
  "state.get": (call) =>
    publicState({ state, session, vault }, call.from === "panel" ? call.message.tabId : null, {
      readModelFact: modelFactReader(),
      contextSizeOf: contextSizeReader(),
    }),
  "workspace.get": async ({ message: { tabId } }) => {
    const stored = await session.readWorkspace(tabId);
    // Not the same as an empty tab: the user's drafts may still be there.
    if (stored.status === "unreadable") {
      throw new AppFailure({ code: "E9", reason: "workspace_unreadable" });
    }
    return {
      workspace: stored.status === "ok" ? stored.value : null,
      incoming: await session.readIncoming(tabId),
    };
  },
  "page.report": async ({ tabId, message }) => {
    if (await session.putPageState(tabId, message.page)) {
      await events.publish({ type: "work.changed" });
    }
    return {};
  },
  "page.open-panel": async ({ tabId, message }) => {
    await openPanelWith(session)(tabId, message);
    return {};
  },
  "page.open-setup": async ({ message: { route } }) => {
    await openSetup(session)(route);
    return {};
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
