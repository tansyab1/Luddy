/** Drafting and adjusting as jobs (FR-4, FR-5). Each one sends exactly one request (FR-23). */
import type { z } from "zod";
import {
  type CallContext,
  contextFor,
  type GenerateRequest,
  type ModelProvider,
  readAnswer,
} from "@/features/providers/domain/provider";
import type { Draft, PostContext, Workspace } from "@/shared/messaging/contracts";
import { AppFailure, type ProviderType } from "@/shared/messaging/errors";
import type { JobContext, JobHandlers } from "@/shared/messaging/jobs";
import { isSameText } from "@/shared/messaging/same-text";
import type { SessionStore } from "@/shared/storage/session-store";
import { adjustedAnswer, draftsAnswer } from "../domain/answers";
import { draftBudget } from "../domain/draft-budget";
import { fitSource } from "../domain/fit-source";
import { adjustRequest, draftRequest } from "../domain/prompt";
import { unknownDraft } from "./draft-set";

type Options = Readonly<{
  providers: ReadonlyMap<ProviderType, ModelProvider>;
  withKeyOf: (provider: ProviderType) => CallContext["withKey"];
  /** Null: the model has room for more than Luddy ever sends. */
  contextTokensOf: (
    place: Pick<CallContext, "model" | "baseUrl" | "signal"> &
      Readonly<{ providerType: ProviderType }>,
  ) => Promise<number | null>;
  session: Pick<
    SessionStore,
    "readWorkspace" | "saveWorkspace" | "updateWorkspace" | "readIncoming" | "dropIncoming"
  >;
}>;

/** The voice task fills it in. */
const NO_VOICE = null;

const notAvailable = () => new AppFailure({ code: "E9", reason: "not_available" });

/** The user would lose words that nobody has asked about (AC-006c). */
const editedDrafts = () => new AppFailure({ code: "E9", reason: "edited_drafts" });

type Asked = Readonly<{
  source: PostContext;
  isPartKnown?: boolean | undefined;
  /** The draft that is adjusted. */
  draft?: string;
}>;

/**
 * Cuts the text to what the model can take. The screen has done the same before and has said so. If
 * it has not, nothing is sent, because Luddy never leaves out text without saying it (R-031).
 */
function fitted({ source, isPartKnown = false, draft }: Asked, contextTokens: number | null) {
  const budget = draftBudget(contextTokens);
  const fit = fitSource({ source, budget, ...(draft !== undefined && { draft }) });
  if (fit.status === "too-long" || (fit.isPartial && !isPartKnown)) {
    throw new AppFailure({ code: "E14", reason: "text_too_long" });
  }
  return fit.source;
}

type Question<T> = Readonly<{
  asked: Asked;
  /** The request, made of the text that fits. */
  request: (source: PostContext) => GenerateRequest;
  answer: z.ZodType<T>;
}>;

/** The only place that sends. The runner has checked `to` right before. */
const createAsk =
  ({ providers, withKeyOf, contextTokensOf }: Options) =>
  <T>({ send }: JobContext, { asked, request, answer }: Question<T>): Promise<T> =>
    send(async (signal, to) => {
      const { providerType, model, baseUrl } = to;
      const provider = providerType && providers.get(providerType);
      if (!provider) throw notAvailable();
      const source = fitted(asked, await contextTokensOf({ providerType, model, baseUrl, signal }));
      const context = contextFor(to, signal, withKeyOf(providerType));
      const { text } = await provider.generate(request(source), context);
      return readAnswer(providerType, text, answer);
    });

const draftIn = (workspace: Workspace, draftId: string) =>
  workspace.draftSet?.drafts.find((draft) => draft.draftId === draftId);

/**
 * The new version counts as an edit: the user's words may be in it, so new drafts must ask first.
 * Null if the draft has gone, for example because the user discarded it.
 */
function withDraft(workspace: Workspace, changed: Draft): Workspace | null {
  const { draftSet } = workspace;
  if (!draftSet || !draftIn(workspace, changed.draftId)) return null;
  const drafts = draftSet.drafts.map((draft) =>
    draft.draftId === changed.draftId ? { ...draft, editedText: changed.text } : draft,
  );
  return { ...workspace, draftSet: { ...draftSet, drafts } };
}

type Tools = Pick<Options, "session"> & Readonly<{ ask: ReturnType<typeof createAsk> }>;

async function readWorkspace(session: Options["session"], tabId: number) {
  const stored = await session.readWorkspace(tabId);
  return stored.status === "ok" ? stored.value : null;
}

/** What the tab has now. Refuses if it has edits, unless they are in the set that the user gave up. */
function replaceable(workspace: Workspace | null, setId?: string): Workspace | null {
  const set = workspace?.draftSet;
  const isEdited = set?.drafts.some(({ text, editedText }) => (editedText ?? text) !== text);
  if (isEdited && set?.setId !== setId) throw editedDrafts();
  return workspace;
}

const createDraft =
  ({ session, ask }: Tools): NonNullable<JobHandlers["draft"]> =>
  async ({ tabId, request }, context) => {
    const { task, source, intentId, isPartKnown, replaces } = request;
    // Findings come with their own task. Drafts without them would not be what was asked for.
    if (tabId === null || intentId !== undefined) throw notAvailable();
    replaceable(await readWorkspace(session, tabId), replaces);
    const incoming = await session.readIncoming(tabId);
    context.report({ type: "progress", step: "drafting" });
    const texts = await ask(context, {
      asked: { source, isPartKnown },
      request: (part) => draftRequest({ task, source: part, voice: NO_VOICE }),
      answer: draftsAnswer,
    });
    const drafts = texts.map((one) => ({ draftId: crypto.randomUUID(), ...one }));
    const setId = crypto.randomUUID();
    await context.store(async () => {
      await session.saveWorkspace(tabId, (current) => {
        // Again, because the drafts may have been edited in another place meanwhile.
        const earlier = replaceable(current, replaces);
        return {
          task,
          source,
          draftSet: {
            setId,
            isUsed: false,
            drafts: drafts.map((one) => ({ ...one, editedText: null })),
          },
          // Research about another post would stand below the wrong text.
          research: earlier && isSameText(earlier.source, source) ? earlier.research : null,
        };
      });
      if (incoming) await session.dropIncoming(tabId, incoming.incomingId);
    });
    return { kind: "draft", setId, drafts };
  };

const createAdjust =
  ({ session, ask }: Tools): NonNullable<JobHandlers["adjust"]> =>
  async ({ tabId, request }, context) => {
    const { draftId, text, change, source, isPartKnown } = request;
    if (tabId === null) throw notAvailable();
    const workspace = await readWorkspace(session, tabId);
    const found = workspace && draftIn(workspace, draftId);
    if (!found) throw unknownDraft();
    context.report({ type: "progress", step: "adjusting" });
    const newText = await ask(context, {
      asked: { source, isPartKnown, draft: text },
      request: (part) => adjustRequest({ source: part, voice: NO_VOICE, text, change }),
      answer: adjustedAnswer(text),
    });
    const changed: Draft = { draftId, angle: found.angle, text: newText };
    const isStored = await context.store(() =>
      session.updateWorkspace(tabId, (current) => withDraft(current, changed)),
    );
    if (!isStored) throw unknownDraft();
    return { kind: "adjust", draft: changed };
  };

export function createDraftJobs(options: Options) {
  const tools = { session: options.session, ask: createAsk(options) };
  return { draft: createDraft(tools), adjust: createAdjust(tools) };
}
