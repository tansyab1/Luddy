/**
 * What lasts until Chrome closes: the work of each tab, drafts from findings, diagnostics, and the
 * count of jobs that pages started. It survives a restart of the worker, and it is never on disk
 * (architecture §6). Page scripts cannot read `chrome.storage.session`.
 */
import { z } from "zod";
import {
  DIAGNOSTICS_MAX_COUNT,
  PAGE_JOBS_PER_MINUTE_MAX_COUNT,
  WORKSPACES_MAX_COUNT,
} from "@/shared/config/limits";
import { isUuid, type Uuid } from "@/shared/lib/uuid";
import {
  type Incoming,
  MESSAGES,
  type RequestFrom,
  type Workspace,
} from "@/shared/messaging/contracts";
import {
  ERROR_CODES,
  POLICY_REASONS,
  providerType,
  searchServiceId,
} from "@/shared/messaging/errors";
import { StorageError } from "./database";
import type { ReadResult } from "./records";
import { inSession, type SessionArea } from "./session-area";

const MINUTE_MS = 60_000;
/** How often pages may bring the setup to the front. No limit of the architecture; see T-042. */
export const SETUP_OPENINGS_PER_MINUTE = 5;

const WORKSPACE_ORDER = "workspace-order";
const DIAGNOSTICS = "diagnostics";
const PAGE_JOBS = "page-jobs";
const SETUP_OPENINGS = "setup-openings";
const PAGE_STATES = "page-states";
const workspaceKey = (tabId: number) => `workspace:${tabId}`;
const intentKey = (tabId: number) => `intent:${tabId}`;
const incomingKey = (tabId: number) => `incoming:${tabId}`;
/** All that belongs to one tab, and goes with it. */
const keysOf = (tabId: number) => [workspaceKey(tabId), intentKey(tabId), incomingKey(tabId)];

const workspaceRecord = MESSAGES["workspace.get"].response.shape.workspace.unwrap();
const incomingRecord = MESSAGES["workspace.get"].response.shape.incoming.unwrap();
const { researchId, claimIds, includeLinks } =
  MESSAGES["panel.draft-from-findings"].requests.panel.shape;
const intentRecord = z.strictObject({
  intentId: MESSAGES["panel.draft-from-findings"].response.shape.intentId,
  researchId,
  claimIds,
  includeLinks,
});
const tabIds = z.array(z.int());
const moments = z.array(z.number());
const { page } = MESSAGES["page.report"].requests.page.shape;
const pageStates = z.array(z.strictObject({ tabId: z.int(), page }));
type PageState = z.infer<typeof page>;

export const DIAGNOSTIC_EVENTS = [
  "message_refused",
  "message_failed",
  "subscriber_failed",
  "job_finished",
] as const;

/** The allow-list of SR-19. No field can hold text: neither the types nor the checks let it in. */
const diagnosticRecord = z.strictObject({
  event: z.enum(DIAGNOSTIC_EVENTS),
  requestId: z.custom<Uuid>((value) => typeof value === "string" && isUuid(value)).nullable(),
  providerType: z.union([providerType, searchServiceId]).nullable(),
  code: z.enum([...ERROR_CODES, ...POLICY_REASONS]).nullable(),
  status: z.int().nullable(),
  durationMs: z.number().nullable(),
});
const diagnosticEntry = diagnosticRecord.extend({ at: z.iso.datetime() });

export type Diagnostic = z.infer<typeof diagnosticRecord>;
export type DiagnosticEntry = z.infer<typeof diagnosticEntry>;
/** Made by the panel for one tab, taken once by the draft job of that tab (R-027). */
export type DraftIntent = z.infer<typeof intentRecord>;
type Edit = Omit<RequestFrom<"page", "workspace.save-edit">, "v" | "type">;

/** Runs one piece of work after the other, so that a change is never built on an old value. */
function createQueue() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const result = last.then(work);
    last = result.catch(() => undefined);
    return result;
  };
}

type Queue = ReturnType<typeof createQueue>;
type Options = Readonly<{
  /** Text has arrived for a tab whose panel may be open already. */
  onIncoming?: () => Promise<void>;
}>;
type Tools = Readonly<{ area: SessionArea; inTurn: Queue }> & Options;

const get = async (area: SessionArea, key: string): Promise<unknown> =>
  (await inSession(area.get(key)))[key];
const set = (area: SessionArea, items: Record<string, unknown>) => inSession(area.set(items));
const remove = (area: SessionArea, keys: string[]) => inSession(area.remove(keys));

const unreadable = { status: "unreadable" } as const;

function withEdit(workspace: Workspace, { setId, draftId, text }: Edit): Workspace | null {
  const { draftSet } = workspace;
  if (draftSet?.setId !== setId) return null;
  if (!draftSet.drafts.some((draft) => draft.draftId === draftId)) return null;
  const drafts = draftSet.drafts.map((draft) =>
    draft.draftId === draftId ? { ...draft, editedText: text } : draft,
  );
  return { ...workspace, draftSet: { ...draftSet, drafts } };
}

const readOrder = async (area: SessionArea) =>
  tabIds.safeParse(await get(area, WORKSPACE_ORDER)).data ?? [];

/** Stores something of a tab. The tab that was not changed for the longest time makes room. */
async function keepFor(area: SessionArea, tabId: number, items: Record<string, unknown>) {
  const order = [...(await readOrder(area)).filter((one) => one !== tabId), tabId];
  await remove(area, order.slice(0, -WORKSPACES_MAX_COUNT).flatMap(keysOf));
  await set(area, { ...items, [WORKSPACE_ORDER]: order.slice(-WORKSPACES_MAX_COUNT) });
}

function workspacesPart({ area, inTurn }: Tools) {
  const read = async (tabId: number): Promise<ReadResult<Workspace>> => {
    const stored = await get(area, workspaceKey(tabId));
    if (stored === undefined) return { status: "missing" };
    const { data } = workspaceRecord.safeParse(stored);
    return data ? { status: "ok", value: data } : unreadable;
  };
  /** Only what can be read again: one wrong field would make all of it unreadable, also the edits. */
  const save = async (tabId: number, workspace: Workspace) => {
    if (!workspaceRecord.safeParse(workspace).success) throw new StorageError("NotAWorkspace");
    await keepFor(area, tabId, { [workspaceKey(tabId)]: workspace });
  };
  /** False: there is no readable workspace, or `change` refused it by returning null. */
  const update = (tabId: number, change: (workspace: Workspace) => Workspace | null) =>
    inTurn(async (): Promise<boolean> => {
      const stored = await read(tabId);
      const changed = stored.status === "ok" ? change(stored.value) : null;
      if (changed) await save(tabId, changed);
      return changed !== null;
    });

  return {
    readWorkspace: (tabId: number): Promise<ReadResult<Workspace>> =>
      inTurn(() => read(tabId)).catch((error: unknown) => {
        if (error instanceof StorageError) return unreadable;
        throw error;
      }),
    /**
     * A function gets what is stored now, or null, and nothing can come between. Use it for all that
     * depends on the stored one. If it throws, nothing changes.
     */
    saveWorkspace: (
      tabId: number,
      next: Workspace | ((current: Workspace | null) => Workspace),
    ): Promise<void> =>
      inTurn(async () => {
        if (typeof next !== "function") return save(tabId, next);
        const stored = await read(tabId);
        return save(tabId, next(stored.status === "ok" ? stored.value : null));
      }),
    updateWorkspace: update,
    saveEdit: (tabId: number, edit: Edit) => update(tabId, (one) => withEdit(one, edit)),
    discardWorkspace: (tabId: number) =>
      inTurn(async () => {
        await remove(area, keysOf(tabId));
        const order = await readOrder(area);
        await set(area, { [WORKSPACE_ORDER]: order.filter((one) => one !== tabId) });
      }),
  };
}

function intentsPart({ area, inTurn }: Tools) {
  const read = async (tabId: number): Promise<DraftIntent | null> =>
    intentRecord.safeParse(await get(area, intentKey(tabId))).data ?? null;

  return {
    /** Replaces an earlier one of the same tab. */
    putIntent: (tabId: number, intent: DraftIntent) =>
      inTurn(() => set(area, { [intentKey(tabId)]: intent })),
    pendingIntentId: async (tabId: number) => (await inTurn(() => read(tabId)))?.intentId ?? null,
    /** Null if it belongs to another tab or was used before. It can be taken once. */
    takeIntent: (tabId: number, intentId: string) =>
      inTurn(async () => {
        const intent = await read(tabId);
        if (intent?.intentId !== intentId) return null;
        await remove(area, [intentKey(tabId)]);
        return intent;
      }),
  };
}

function incomingPart({ area, inTurn, onIncoming }: Tools) {
  const read = async (tabId: number): Promise<Incoming | null> =>
    incomingRecord.safeParse(await get(area, incomingKey(tabId))).data ?? null;

  return {
    /** Replaces an earlier one of the same tab, and tells the open panels. */
    putIncoming: async (tabId: number, { tab, source }: Omit<Incoming, "incomingId">) => {
      const incoming: Incoming = { incomingId: crypto.randomUUID(), tab, source };
      await inTurn(() => keepFor(area, tabId, { [incomingKey(tabId)]: incoming }));
      await onIncoming?.();
    },
    readIncoming: (tabId: number) => inTurn(() => read(tabId)),
    /** Its text was used. One that has arrived since then stays. */
    dropIncoming: (tabId: number, incomingId: string) =>
      inTurn(async () => {
        if ((await read(tabId))?.incomingId === incomingId)
          await remove(area, [incomingKey(tabId)]);
      }),
  };
}

/** What the trigger script has said about the page of a tab. It holds nothing of the page itself. */
function pageStatesPart({ area, inTurn }: Tools) {
  // A damaged list is not the user's data, so a new one may replace it.
  const read = async () => pageStates.safeParse(await get(area, PAGE_STATES)).data ?? [];
  const stateIn = (states: z.infer<typeof pageStates>, tabId: number): PageState | null =>
    states.find((one) => one.tabId === tabId)?.page ?? null;

  return {
    readPageState: (tabId: number) => inTurn(async () => stateIn(await read(), tabId)),
    /** True if this is news. */
    putPageState: (tabId: number, page: PageState) =>
      inTurn(async (): Promise<boolean> => {
        const states = await read();
        if (stateIn(states, tabId) === page) return false;
        const others = states.filter((one) => one.tabId !== tabId);
        await set(area, {
          [PAGE_STATES]: [...others, { tabId, page }].slice(-WORKSPACES_MAX_COUNT),
        });
        return true;
      }),
  };
}

function diagnosticsPart({ area, inTurn }: Tools) {
  // A damaged list is not the user's data, so a new one may replace it.
  const read = async () =>
    z.array(diagnosticEntry).safeParse(await get(area, DIAGNOSTICS)).data ?? [];

  return {
    readDiagnostics: (): Promise<readonly DiagnosticEntry[]> => inTurn(read),
    addDiagnostic: (diagnostic: Diagnostic) =>
      inTurn(async () => {
        const entry = { ...diagnostic, at: new Date().toISOString() };
        if (!diagnosticEntry.safeParse(entry).success) throw new StorageError("NotADiagnostic");
        const entries = [...(await read()), entry].slice(-DIAGNOSTICS_MAX_COUNT);
        await set(area, { [DIAGNOSTICS]: entries });
      }),
  };
}

/**
 * True if a page may do this now, which then counts for a minute. False if not, or unsure. The count
 * is for all pages together.
 */
const takeSlot =
  ({ area, inTurn }: Tools, key: string, perMinute: number) =>
  () =>
    inTurn(async (): Promise<boolean> => {
      const { data: starts } = moments.safeParse((await get(area, key)) ?? []);
      if (!starts) return false;
      const now = Date.now();
      // Both directions, because the user may set the clock back.
      const recent = starts.filter((at) => Math.abs(now - at) < MINUTE_MS);
      if (recent.length >= perMinute) return false;
      await set(area, { [key]: [...recent, now] });
      return true;
    });

export function createSessionStore(area: SessionArea, options: Options = {}) {
  const tools = { area, inTurn: createQueue(), ...options };
  return {
    ...workspacesPart(tools),
    ...intentsPart(tools),
    ...incomingPart(tools),
    ...pageStatesPart(tools),
    ...diagnosticsPart(tools),
    takePageJobSlot: takeSlot(tools, PAGE_JOBS, PAGE_JOBS_PER_MINUTE_MAX_COUNT),
    takeSetupSlot: takeSlot(tools, SETUP_OPENINGS, SETUP_OPENINGS_PER_MINUTE),
  };
}

export type SessionStore = ReturnType<typeof createSessionStore>;
