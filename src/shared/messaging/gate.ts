/**
 * The one place that decides whether a message or a job may run (architecture §7.1). It refuses
 * unless every check says yes, in this order: sender, schema, consent, mode, page limit. Consent and
 * mode are read from the database each time, and what cannot be read counts as no. A page that sends
 * too many messages is refused right after its sender is known.
 */
import type { z } from "zod";
import type { Logger } from "@/shared/lib/logger";
import { isMessagingPath, parseAddress } from "@/shared/lib/address";
import type { GuardedArea } from "@/shared/storage/session-area";
import type { SessionStore } from "@/shared/storage/session-store";
import type { StateRepository } from "@/shared/storage/state-repository";
import type { Vault } from "@/shared/storage/vault";
import {
  type AppJobRequest,
  appJobRequest,
  MESSAGES,
  type MessageType,
  type PageJobRequest,
  pageJobRequest,
  type PanelJobRequest,
  panelJobRequest,
  type RequestFrom,
  type ResponseData,
  type Sender,
} from "./contracts";
import { type AppError, appError, AppFailure, type PolicyReason } from "./errors";
import { createPageRate } from "./page-rate";
import type { WorkerEvents } from "./worker-events";

const LINKEDIN_ORIGIN = "https://www.linkedin.com";

/** The user must be able to set Luddy up, see what is stored, and delete it without agreeing. */
const ALLOWED_WITHOUT_CONSENT: ReadonlySet<MessageType> = new Set<MessageType>([
  "state.get",
  "worker.health",
  "page.open-setup",
  "consent.agree",
  "consent.withdraw",
  "data.list",
  "data.delete",
  "data.delete-all",
  "secret.delete",
  "voice.delete",
]);

/**
 * Chrome opens the side panel only in the same call as the user's click, so for these messages it
 * opens before consent and mode are known. The panel then shows what is missing. Only the opener runs
 * early, and it gets the tab and nothing else; the message waits for every check as any other does.
 */
const OPENS_PANEL_FIRST: ReadonlySet<MessageType> = new Set<MessageType>(["page.open-panel"]);

// Handlers
type SenderOf<Type extends MessageType> = Extract<
  keyof (typeof MESSAGES)[Type]["requests"],
  Sender
>;
/** `tabId` is the tab that Chrome names, never one from the message. */
type Caller<From extends Sender> = From extends "page"
  ? Readonly<{ from: From; tabId: number }>
  : Readonly<{ from: From }>;
type AnyCaller = Caller<"page"> | Caller<"panel"> | Caller<"app">;

export type Call<Type extends MessageType> = {
  [From in SenderOf<Type>]: Caller<From> & Readonly<{ message: RequestFrom<From, Type> }>;
}[SenderOf<Type>];

export type Handlers = Readonly<{
  [Type in MessageType]?: (call: Call<Type>) => Promise<ResponseData<Type>>;
}>;

/** What a feature gets from the worker. */
export type WorkerServices = Readonly<{
  state: StateRepository;
  vault: Vault;
  session: SessionStore;
  /** What `session` and `vault` keep their data in. Only for deleting all of it at once. */
  sessionArea: Pick<GuardedArea, "erase">;
  events: WorkerEvents;
  logger: Logger;
}>;

/** Runs once when the worker starts. A feature subscribes to events here, before it returns. */
export type FeatureWorker = (services: WorkerServices) => Handlers;

export function joinHandlers(features: readonly Handlers[]): Handlers {
  const types = features.flatMap((handlers) => Object.keys(handlers));
  const twice = types.find((type, index) => types.indexOf(type) !== index);
  if (twice) throw new Error(`Two features handle ${twice}`);
  return Object.assign({}, ...features) as Handlers;
}

// Rule 1: the sender. Chrome fills `origin` for every sender, in 116 as in 160, so a missing one is
// refused.
/** LinkedIn changes the address without loading a page, so the frame and the tab may differ. */
function pageCaller(sender: chrome.runtime.MessageSender): AnyCaller | PolicyReason {
  const { frameId, tab, url, origin } = sender;
  if (origin !== LINKEDIN_ORIGIN) return "invalid_request";
  if (frameId !== 0 || tab?.id === undefined) return "invalid_request";
  const addresses = [url, ...(tab.url ? [tab.url] : [])].map(parseAddress);
  if (addresses.some((one) => one?.origin !== LINKEDIN_ORIGIN)) return "invalid_request";
  if (addresses.some((one) => one && isMessagingPath(one.pathname))) return "messaging_page";
  return { from: "page", tabId: tab.id };
}

/** The side panel has neither a tab nor a frame. A page of Luddy in a tab has both. */
function extensionCaller(
  { frameId, tab, origin }: chrome.runtime.MessageSender,
  address: URL,
  extensionId: string,
): AnyCaller | PolicyReason {
  const ownOrigin = `chrome-extension://${extensionId}`;
  const isOwn = (url: string | undefined) => url?.startsWith(`${ownOrigin}/`) === true;
  if (origin !== ownOrigin || !isOwn(address.href)) return "invalid_request";
  if (frameId || (tab && !isOwn(tab.url))) return "invalid_request";
  if (address.pathname === "/sidepanel.html") return { from: "panel" };
  if (address.pathname === "/app.html") return { from: "app" };
  return "invalid_request";
}

function callerOf(
  sender: chrome.runtime.MessageSender | undefined,
  extensionId: string,
): AnyCaller | PolicyReason {
  const address = parseAddress(sender?.url);
  if (!address || sender?.id !== extensionId) return "invalid_request";
  return address.protocol === "chrome-extension:"
    ? extensionCaller(sender, address, extensionId)
    : pageCaller(sender);
}

// Rule 2: the message
type Checked = Readonly<{ type: MessageType; message: unknown }>;

const isMessageType = (type: unknown): type is MessageType =>
  typeof type === "string" && Object.hasOwn(MESSAGES, type);

function checkMessage(message: unknown, from: Sender): Checked | null {
  const type = (message as { type?: unknown } | null | undefined)?.type;
  if (!isMessageType(type)) return null;
  const requests: Partial<Record<Sender, z.ZodType>> = MESSAGES[type].requests;
  const checked = requests[from]?.safeParse(message);
  return checked?.success ? { type, message: checked.data } : null;
}

export type AdmittedJob =
  | (Caller<"page"> & Readonly<{ request: PageJobRequest }>)
  | (Caller<"panel"> & Readonly<{ request: PanelJobRequest }>)
  | (Caller<"app"> & Readonly<{ request: AppJobRequest }>);
export type Admission =
  Readonly<{ ok: true; job: AdmittedJob }> | Readonly<{ ok: false; error: AppError }>;

function checkJob(request: unknown, caller: AnyCaller): AdmittedJob | null {
  if (caller.from === "page") {
    const { data } = pageJobRequest.safeParse(request);
    return data ? { ...caller, request: data } : null;
  }
  if (caller.from === "panel") {
    const { data } = panelJobRequest.safeParse(request);
    return data ? { ...caller, request: data } : null;
  }
  const { data } = appJobRequest.safeParse(request);
  return data ? { ...caller, request: data } : null;
}

// The gate
type Options = Readonly<{
  extensionId: string;
  hasInPage: boolean;
  state: Pick<StateRepository, "consentStatus" | "readSettings">;
  session: Pick<SessionStore, "takePageJobSlot">;
  openPanel: (tabId: number) => Promise<void>;
  /** Whether Chrome gives Luddy access to LinkedIn. The user can take it away at any time. */
  hasAccess: () => Promise<boolean>;
  logger: Logger;
  handlers: Handlers;
}>;
type Answer = Readonly<{ v: 1; ok: true; data: unknown } | { v: 1; ok: false; error: AppError }>;

const policy = (reason: PolicyReason): AppError => ({ code: "policy", reason });
const internal = (reason: string): AppError => ({ code: "E9", reason });
const codeOf = (error: AppError) => (error.code === "policy" ? error.reason : error.code);
const refusedWith = (error: AppError) => ({ v: 1, ok: false, error }) as const;
const isYes = (question: Promise<boolean>) => question.catch(() => false);

/** Consent, then mode, and for a page also its access. Null: go on. */
type CheckOptions = Pick<Options, "state" | "hasInPage" | "hasAccess">;
const createChecks = ({ state, hasInPage, hasAccess }: CheckOptions) => {
  const hasConsent = () => isYes(state.consentStatus().then((status) => status === "given"));
  const isInPageOn = async () => {
    const settings = await state.readSettings();
    // A page that is open keeps its script when the access goes, so Chrome is asked each time.
    return settings.status === "ok" && settings.value.mode === "in-page" && hasAccess();
  };
  return {
    /** Known without waiting, so that it also comes before the panel opens. */
    callerRefusal: (caller: AnyCaller): PolicyReason | null =>
      caller.from === "page" && !hasInPage ? "mode_off" : null,
    refusal: async (caller: AnyCaller, type?: MessageType): Promise<PolicyReason | null> => {
      if (type && ALLOWED_WITHOUT_CONSENT.has(type)) return null;
      if (!(await hasConsent())) return "consent_missing";
      if (caller.from === "page" && !(await isYes(isInPageOn()))) return "mode_off";
      return null;
    },
  };
};

type Checks = ReturnType<typeof createChecks>;

/** Only an error of the contract goes out. Any other one may quote text or a key, so it ends here. */
export function reportable(error: unknown): AppError {
  const { data } = appError.safeParse(error instanceof AppFailure ? error.error : null);
  return data ?? internal("internal_error");
}

/** The contract is checked on the way out too, so no handler can give away a key by mistake. */
async function runHandler(
  handlers: Handlers,
  { type, message }: Checked,
  caller: AnyCaller,
): Promise<Answer> {
  // `checkMessage` has matched the message with this type and sender.
  const handler = handlers[type] as ((call: object) => Promise<unknown>) | undefined;
  if (!handler) return refusedWith(internal("not_available"));
  try {
    const answer = await handler({ ...caller, message });
    const { success, data } = MESSAGES[type].response.safeParse(answer);
    return success ? { v: 1, ok: true, data } : refusedWith(internal("invalid_answer"));
  } catch (error) {
    return refusedWith(reportable(error));
  }
}

/** Consent and mode only: a job that is already running was counted when it began. */
const jobRefusal = async (checks: Checks, caller: AnyCaller) =>
  checks.callerRefusal(caller) ?? (await checks.refusal(caller));

/** Decides on a job. The runner adds the limits for running jobs and checks the destination. */
async function decideJob(
  request: unknown,
  sender: chrome.runtime.MessageSender | undefined,
  checks: Checks,
  { extensionId, session }: Options,
): Promise<AdmittedJob | PolicyReason> {
  const caller = callerOf(sender, extensionId);
  if (typeof caller === "string") return caller;
  const job = checkJob(request, caller);
  if (!job) return "invalid_request";
  const reason = await jobRefusal(checks, caller);
  if (reason) return reason;
  const isFree = caller.from !== "page" || (await isYes(session.takePageJobSlot()));
  return isFree ? job : "rate_limited";
}

/** No note about it in the diagnostics: a flood would fill them. */
function createFloodCheck() {
  const take = createPageRate();
  return (caller: AnyCaller) => caller.from === "page" && !take(caller.tabId);
}

/** Fails if Chrome refuses, whether it says so at once or later. */
const opener = (openPanel: Options["openPanel"]) => async (tabId: number) => {
  await openPanel(tabId);
  return true;
};

export function createGate(options: Options) {
  const { extensionId, openPanel, logger, handlers } = options;
  const checks = createChecks(options);
  const isTooMuch = createFloodCheck();

  const refuse = async (reason: PolicyReason) => {
    await logger.log({ event: "message_refused", code: reason });
    return refusedWith(policy(reason));
  };
  const open = opener(openPanel);

  return {
    /** Answers a one-shot message. It never fails. */
    answer: async (message: unknown, sender: chrome.runtime.MessageSender): Promise<Answer> => {
      const caller = callerOf(sender, extensionId);
      if (typeof caller === "string") return refuse(caller);
      if (isTooMuch(caller)) return refusedWith(policy("rate_limited"));
      const checked = checkMessage(message, caller.from);
      if (!checked) return refuse("invalid_request");
      const early = checks.callerRefusal(caller);
      if (early) return refuse(early);

      // Nothing above waits, so Chrome still sees the user's click here.
      const opensPanel = caller.from === "page" && OPENS_PANEL_FIRST.has(checked.type);
      const opened = opensPanel ? isYes(open(caller.tabId)) : null;

      const reason = await checks.refusal(caller, checked.type);
      if (reason) return refuse(reason);
      if (opened && !(await opened)) return refusedWith(internal("panel_not_opened"));

      const answer = await runHandler(handlers, checked, caller);
      if (!answer.ok) await logger.log({ event: "message_failed", code: codeOf(answer.error) });
      return answer;
    },

    admitJob: async (
      request: unknown,
      sender: chrome.runtime.MessageSender | undefined,
    ): Promise<Admission> => {
      const decision = await decideJob(request, sender, checks, options);
      if (typeof decision !== "string") return { ok: true, job: decision };
      const { error } = await refuse(decision);
      return { ok: false, error };
    },

    /** Whether a job that was admitted may still run. Null: go on. */
    recheckJob: (job: AdmittedJob): Promise<PolicyReason | null> => jobRefusal(checks, job),
  };
}

export type Gate = ReturnType<typeof createGate>;
