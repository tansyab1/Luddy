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
import { MESSAGES, type RequestFrom, type Workspace } from "@/shared/messaging/contracts";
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

const WORKSPACE_ORDER = "workspace-order";
const DIAGNOSTICS = "diagnostics";
const PAGE_JOBS = "page-jobs";
const workspaceKey = (tabId: number) => `workspace:${tabId}`;
const intentKey = (tabId: number) => `intent:${tabId}`;

const workspaceRecord = MESSAGES["workspace.get"].response.shape.workspace.unwrap();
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
type Tools = Readonly<{ area: SessionArea; inTurn: Queue }>;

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

function workspacesPart({ area, inTurn }: Tools) {
  const readOrder = async () => tabIds.safeParse(await get(area, WORKSPACE_ORDER)).data ?? [];
  const read = async (tabId: number): Promise<ReadResult<Workspace>> => {
    const stored = await get(area, workspaceKey(tabId));
    if (stored === undefined) return { status: "missing" };
    const { data } = workspaceRecord.safeParse(stored);
    return data ? { status: "ok", value: data } : unreadable;
  };
  const save = async (tabId: number, workspace: Workspace) => {
    const order = [...(await readOrder()).filter((one) => one !== tabId), tabId];
    const kept = order.slice(-WORKSPACES_MAX_COUNT);
    const gone = order.slice(0, -WORKSPACES_MAX_COUNT);
    await remove(area, [...gone.map(workspaceKey), ...gone.map(intentKey)]);
    await set(area, { [workspaceKey(tabId)]: workspace, [WORKSPACE_ORDER]: kept });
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
    /** The workspace that was not changed for the longest time makes room for a new one. */
    saveWorkspace: (tabId: number, workspace: Workspace) => inTurn(() => save(tabId, workspace)),
    updateWorkspace: update,
    saveEdit: (tabId: number, edit: Edit) => update(tabId, (one) => withEdit(one, edit)),
    discardWorkspace: (tabId: number) =>
      inTurn(async () => {
        await remove(area, [workspaceKey(tabId), intentKey(tabId)]);
        const order = await readOrder();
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

const pageJobsPart = ({ area, inTurn }: Tools) => ({
  /** True if a page may start a job now, which then counts for a minute. False if not, or unsure. */
  takePageJobSlot: () =>
    inTurn(async (): Promise<boolean> => {
      const { data: starts } = moments.safeParse((await get(area, PAGE_JOBS)) ?? []);
      if (!starts) return false;
      const now = Date.now();
      // Both directions, because the user may set the clock back.
      const recent = starts.filter((at) => Math.abs(now - at) < MINUTE_MS);
      if (recent.length >= PAGE_JOBS_PER_MINUTE_MAX_COUNT) return false;
      await set(area, { [PAGE_JOBS]: [...recent, now] });
      return true;
    }),
});

export function createSessionStore(area: SessionArea) {
  const tools = { area, inTurn: createQueue() };
  return {
    ...workspacesPart(tools),
    ...intentsPart(tools),
    ...diagnosticsPart(tools),
    ...pageJobsPart(tools),
  };
}

export type SessionStore = ReturnType<typeof createSessionStore>;
