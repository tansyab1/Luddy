/**
 * Whether Chrome starts Luddy's trigger in LinkedIn's pages. For the worker only. The stored settings
 * decide, so a restart of the worker or an update of Luddy cannot leave the wrong answer behind.
 */
import { LINKEDIN_ACCESS } from "@/shared/config/linkedin-access";
import type { StateRepository } from "@/shared/storage/state-repository";

type State = Pick<StateRepository, "consentStatus" | "readSettings">;

const ID = "luddy-trigger";
const SCRIPT: chrome.scripting.RegisteredContentScript = {
  id: ID,
  js: ["trigger.js"],
  matches: LINKEDIN_ACCESS.origins,
  allFrames: false,
  runAt: "document_idle",
};

async function isWanted(state: State): Promise<boolean> {
  const [consent, settings] = await Promise.all([state.consentStatus(), state.readSettings()]);
  if (consent !== "given" || settings.status !== "ok") return false;
  return settings.value.mode === "in-page" && chrome.permissions.contains(LINKEDIN_ACCESS);
}

async function sync(state: State): Promise<void> {
  const wanted = await isWanted(state);
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [ID] });
  if (wanted === registered.length > 0) return;
  if (wanted) await chrome.scripting.registerContentScripts([SCRIPT]);
  else await chrome.scripting.unregisterContentScripts({ ids: [ID] });
}

const queues = new WeakMap<State, Promise<void>>();

/** Makes Chrome's list agree with the settings. One after the other: Chrome refuses an ID twice. */
export function syncTriggerScript(state: State): Promise<void> {
  const last = queues.get(state) ?? Promise.resolve();
  const next = last.catch(() => undefined).then(() => sync(state));
  queues.set(state, next);
  return next;
}

/** The user can give and take access in Chrome's own settings too. */
export function watchAccess(onChange: () => Promise<void>): void {
  const follow = () => void onChange();
  chrome.permissions.onAdded.addListener(follow);
  chrome.permissions.onRemoved.addListener(follow);
}
