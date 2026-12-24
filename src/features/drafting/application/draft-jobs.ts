/** Drafting and adjusting as jobs (FR-4, FR-5). Each one sends exactly one request (FR-23). */
import type { z } from "zod";
import {
  type CallContext,
  contextFor,
  type GenerateRequest,
  type ModelProvider,
  readAnswer,
} from "@/features/providers/domain/provider";
import type { ReadVoice } from "@/features/voice/application/voice-for-drafts";
import { DRAFT_MAX_CHARS } from "@/shared/config/limits";
import type { Draft, PostContext, VoiceProfile, Workspace } from "@/shared/messaging/contracts";
import { AppFailure, type ProviderType } from "@/shared/messaging/errors";
import type { JobContext, JobHandlers } from "@/shared/messaging/jobs";
import { isSameText, textOfResearch } from "@/shared/messaging/same-text";
import type { SessionStore } from "@/shared/storage/session-store";
import { adjustedAnswer, draftsAnswer, type DraftText } from "../domain/answers";
import { draftBudget } from "../domain/draft-budget";
import { budgetBeside, findingData, withLinks, wordsBeside } from "../domain/findings";
import { fitSource } from "../domain/fit-source";
import { adjustRequest, draftRequest } from "../domain/prompt";
import { quotesSample } from "../domain/sample-quotes";
import { withholdLinks } from "../domain/withheld-links";
import { unknownDraft } from "./draft-set";
import { refusedFindings } from "@/features/research/application/findings-intent";
import { type Findings, NO_FINDINGS, takeFindings } from "./findings-input";

type Options = Readonly<{
  providers: ReadonlyMap<ProviderType, ModelProvider>;
  withKeyOf: (provider: ProviderType) => CallContext["withKey"];
  /** Null: the model has room for more than Luddy ever sends. */
  contextTokensOf: (
    place: Pick<CallContext, "model" | "baseUrl" | "signal"> &
      Readonly<{ providerType: ProviderType }>,
  ) => Promise<number | null>;
  readVoice: ReadVoice;
  session: Pick<
    SessionStore,
    | "readWorkspace"
    | "saveWorkspace"
    | "updateWorkspace"
    | "readIncoming"
    | "dropIncoming"
    | "takeIntent"
  >;
}>;

const notAvailable = () => new AppFailure({ code: "E9", reason: "not_available" });

/** The user would lose words that nobody has asked about (AC-006c). */
const editedDrafts = () => new AppFailure({ code: "E9", reason: "edited_drafts" });

type Asked = Readonly<{
  source: PostContext;
  isPartKnown?: boolean | undefined;
  /** The draft that is adjusted. */
  draft?: string;
  /** What the user has chosen from the research. It is never shortened. */
  claims?: Findings["claims"];
}>;

type Texts = Readonly<{ source: PostContext; voice: VoiceProfile | null }>;

/**
 * Cuts the text to what the model can take. The screen has done the same before and has said so. If
 * it has not, nothing is sent, because Luddy never leaves out text without saying it (R-031).
 */
function fitted(
  { source, isPartKnown = false, draft, claims = [] }: Asked,
  contextTokens: number | null,
  voice: VoiceProfile | null,
): Texts {
  const budget = budgetBeside(claims, draftBudget(contextTokens, voice));
  const samples = voice?.samples ?? [];
  const fit = fitSource({ source, budget, samples, ...(draft !== undefined && { draft }) });
  if (fit.status === "too-long" || (fit.isPartial && !isPartKnown)) {
    throw new AppFailure({ code: "E14", reason: "text_too_long" });
  }
  const kept = samples.slice(0, samples.length - fit.samplesLeftOut);
  return { source: fit.source, voice: voice && { ...voice, samples: kept } };
}

type Question<T> = Readonly<{
  asked: Asked;
  /** The request, made of the text that fits. */
  request: (texts: Texts) => GenerateRequest;
  answer: z.ZodType<T>;
}>;

type Answered = string | readonly DraftText[];

/** An answer with the words of a writing sample is as wrong as one with a wrong shape. */
function withoutSamples<T extends Answered>(
  answer: z.ZodType<T>,
  voice: VoiceProfile | null,
  { source, draft = "", claims = [] }: Asked,
): z.ZodType<T> {
  const { text, target, comments } = source;
  const found = claims.map((claim) => JSON.stringify(findingData(claim)));
  const seen = [draft, text, target?.text ?? "", ...comments.map((one) => one.text), ...found];
  // Sent as facts about the user, so a draft may use them, also if a sample has the same sentence.
  const known = [...seen, voice?.expertise ?? ""];
  return answer.refine((value: Answered) => {
    const drafts = typeof value === "string" ? [value] : value.map((one) => one.text);
    return !quotesSample(drafts, voice?.samples ?? [], known);
  });
}

/** The only place that sends. The runner has checked `to` right before. */
const createAsk =
  ({ providers, withKeyOf, contextTokensOf, readVoice }: Options) =>
  <T extends Answered>({ send }: JobContext, { asked, request, answer }: Question<T>): Promise<T> =>
    send(async (signal, to) => {
      const { providerType, model, baseUrl } = to;
      const provider = providerType && providers.get(providerType);
      if (!provider) throw notAvailable();
      const place = { providerType, model, baseUrl, signal };
      const [tokens, voice] = await Promise.all([contextTokensOf(place), readVoice()]);
      const texts = fitted(asked, tokens, voice);
      const context = contextFor(to, signal, withKeyOf(providerType));
      const { text } = await provider.generate(request(texts), context);
      return readAnswer(providerType, text, withoutSamples(answer, texts.voice, asked));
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

/** The user has paid for it, so it stays, and with it the text that it is about. */
function keptResearch(earlier: Workspace | null, source: PostContext) {
  if (!earlier?.research) return { research: null };
  const { research } = earlier;
  const about = textOfResearch(earlier);
  return isSameText(about, source) ? { research } : { research, researchSource: about };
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
    const { task, source, isPartKnown, replaces } = request;
    const intentId = "intentId" in request ? request.intentId : undefined;
    if (tabId === null) throw notAvailable();
    replaceable(await readWorkspace(session, tabId), replaces);
    const { claims, links } =
      intentId === undefined
        ? NO_FINDINGS
        : await takeFindings(session, { tabId, intentId, source });
    const added = links?.added ?? [];
    const maxChars = wordsBeside(added);
    const incoming = await session.readIncoming(tabId);
    context.report({ type: "progress", step: "drafting" });
    const texts = await ask(context, {
      asked: { source, isPartKnown, claims },
      request: (texts) => draftRequest({ task, ...texts, findings: claims, maxChars }),
      answer: draftsAnswer(maxChars),
    });
    const drafts = texts.map(({ angle, text }) => ({
      ...{ draftId: crypto.randomUUID(), angle, text: withLinks(text, added) },
    }));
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
            ...(links && { links: { ...links, added: [...added] } }),
            drafts: drafts.map((one) => ({ ...one, editedText: null })),
          },
          ...keptResearch(earlier, source),
        };
      });
      if (incoming) await session.dropIncoming(tabId, incoming.incomingId);
    });
    const linksLeftOut = links?.leftOut ?? 0;
    return { kind: "draft", setId, drafts, ...(linksLeftOut > 0 && { linksLeftOut }) };
  };

/** Without links that code has added, the whole draft is the user's, and so are its addresses. */
function wordsOf(text: string, added: readonly string[]) {
  if (added.length === 0) {
    return { words: text, maxChars: DRAFT_MAX_CHARS, restore: (answer: string) => answer };
  }
  const { hasRoom, ...withheld } = withholdLinks(text, added);
  if (withheld.words === "") throw refusedFindings();
  if (!hasRoom) throw new AppFailure({ code: "E14", reason: "text_too_long" });
  return withheld;
}

const createAdjust =
  ({ session, ask }: Tools): NonNullable<JobHandlers["adjust"]> =>
  async ({ tabId, request }, context) => {
    const { draftId, text, change, source, isPartKnown } = request;
    if (tabId === null) throw notAvailable();
    const workspace = await readWorkspace(session, tabId);
    const found = workspace && draftIn(workspace, draftId);
    if (!found) throw unknownDraft();
    const { words, maxChars, restore } = wordsOf(text, workspace.draftSet?.links?.added ?? []);
    context.report({ type: "progress", step: "adjusting" });
    const answer = await ask(context, {
      asked: { source, isPartKnown, draft: words },
      request: (texts) => adjustRequest({ ...texts, text: words, change, maxChars }),
      answer: adjustedAnswer(words, maxChars),
    });
    const changed: Draft = { draftId, angle: found.angle, text: restore(answer) };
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
