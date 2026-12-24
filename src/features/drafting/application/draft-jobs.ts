/** Drafting and adjusting as jobs (FR-4, FR-5). Each one sends exactly one request (FR-23). */
import type { z } from "zod";
import {
  type CallContext,
  contextFor,
  type GenerateRequest,
  type ModelProvider,
  readAnswer,
} from "@/features/providers/domain/provider";
import { SENT_TEXT_MAX_CHARS } from "@/shared/config/limits";
import type { Draft, PostContext, Workspace } from "@/shared/messaging/contracts";
import { AppFailure, type ProviderType } from "@/shared/messaging/errors";
import type { JobContext, JobHandlers } from "@/shared/messaging/jobs";
import type { SessionStore } from "@/shared/storage/session-store";
import { adjustedAnswer, draftsAnswer } from "../domain/answers";
import { adjustRequest, draftRequest } from "../domain/prompt";
import { unknownDraft } from "./draft-set";

type Options = Readonly<{
  providers: ReadonlyMap<ProviderType, ModelProvider>;
  withKeyOf: (provider: ProviderType) => CallContext["withKey"];
  session: Pick<SessionStore, "readWorkspace" | "saveWorkspace" | "updateWorkspace">;
}>;

/** The voice task fills it in. */
const NO_VOICE = null;

const notAvailable = () => new AppFailure({ code: "E9", reason: "not_available" });

/** Text that other people wrote, or that the user pasted. All of it is sent. */
const lengthOf = ({ text, target, comments }: PostContext) =>
  [text, target?.text ?? "", ...comments.map((comment) => comment.text)].join("").length;

/**
 * Luddy cuts no text without saying so (R-031), and the notice for it does not exist yet. So a text
 * above the limit is not sent at all.
 */
function refuseTooLong(source: PostContext): void {
  if (lengthOf(source) > SENT_TEXT_MAX_CHARS) {
    throw new AppFailure({ code: "E14", reason: "text_too_long" });
  }
}

/** The only place that sends. The runner has checked `to` right before. */
const createAsk =
  ({ providers, withKeyOf }: Options) =>
  <T>({ send }: JobContext, request: GenerateRequest, answer: z.ZodType<T>): Promise<T> =>
    send(async (signal, to) => {
      const { providerType } = to;
      const provider = providerType && providers.get(providerType);
      if (!provider) throw notAvailable();
      const context = contextFor(to, signal, withKeyOf(providerType));
      const { text } = await provider.generate(request, context);
      return readAnswer(providerType, text, answer);
    });

const draftIn = (workspace: Workspace, draftId: string) =>
  workspace.draftSet?.drafts.find((draft) => draft.draftId === draftId);

/** Null if the draft has gone, for example because the user discarded it. */
function withDraft(workspace: Workspace, changed: Draft): Workspace | null {
  const { draftSet } = workspace;
  if (!draftSet || !draftIn(workspace, changed.draftId)) return null;
  const drafts = draftSet.drafts.map((draft) =>
    draft.draftId === changed.draftId ? { ...changed, editedText: null } : draft,
  );
  return { ...workspace, draftSet: { ...draftSet, drafts } };
}

type Tools = Pick<Options, "session"> & Readonly<{ ask: ReturnType<typeof createAsk> }>;

async function readWorkspace(session: Options["session"], tabId: number) {
  const stored = await session.readWorkspace(tabId);
  return stored.status === "ok" ? stored.value : null;
}

const createDraft =
  ({ session, ask }: Tools): NonNullable<JobHandlers["draft"]> =>
  async ({ tabId, request }, context) => {
    const { task, source, intentId } = request;
    // Findings come with their own task. Drafts without them would not be what was asked for.
    if (tabId === null || intentId !== undefined) throw notAvailable();
    refuseTooLong(source);
    context.report({ type: "progress", step: "drafting" });
    const texts = await ask(context, draftRequest({ task, source, voice: NO_VOICE }), draftsAnswer);
    const drafts = texts.map((one) => ({ draftId: crypto.randomUUID(), ...one }));
    const setId = crypto.randomUUID();
    await context.store(async () => {
      const earlier = await readWorkspace(session, tabId);
      await session.saveWorkspace(tabId, {
        task,
        source,
        draftSet: {
          setId,
          isUsed: false,
          drafts: drafts.map((one) => ({ ...one, editedText: null })),
        },
        // Research about another post would stand below the wrong text.
        research: earlier?.source.text === source.text ? earlier.research : null,
      });
    });
    return { kind: "draft", setId, drafts };
  };

const createAdjust =
  ({ session, ask }: Tools): NonNullable<JobHandlers["adjust"]> =>
  async ({ tabId, request }, context) => {
    const { draftId, text, change, source } = request;
    if (tabId === null) throw notAvailable();
    const workspace = await readWorkspace(session, tabId);
    const found = workspace && draftIn(workspace, draftId);
    if (!found) throw unknownDraft();
    refuseTooLong(source);
    context.report({ type: "progress", step: "adjusting" });
    const prompt = adjustRequest({ source, voice: NO_VOICE, text, change });
    const newText = await ask(context, prompt, adjustedAnswer(text));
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
