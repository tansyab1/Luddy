/**
 * The single internal contract (architecture §7.1, RS-22): every message between Luddy's parts,
 * every job, and every answer. All objects are strict, carry `v: 1` and have length limits. Types
 * are inferred from the schemas. Who may send a message follows from which senders it lists.
 */
import { visibleText } from "@/shared/lib/visible-text";
import { z } from "zod";
import {
  AVOID_PHRASE_MAX_CHARS,
  AVOID_PHRASES_MAX_COUNT,
  CLAIMS_MAX_COUNT,
  COMMENT_MAX_CHARS,
  COMMENTS_MAX_COUNT,
  DRAFT_MAX_CHARS,
  EXPERTISE_MAX_CHARS,
  PASTED_TEXT_MAX_CHARS,
  SEARCH_QUERY_MAX_CHARS,
  SENT_TEXT_MAX_CHARS,
  SOURCES_PER_CLAIM_MAX_COUNT,
  WRITING_SAMPLE_MAX_CHARS,
  WRITING_SAMPLES_MAX_COUNT,
} from "@/shared/config/limits";
import { appError, PROVIDER_TYPES, providerType, searchServiceId } from "./errors";

// Limits of this contract only. They bound a message; they are not product rules.
export const LABEL_MAX_CHARS = 200;
const SENTENCES_MAX_CHARS = 2_000;
const ADDRESS_MAX_CHARS = 2_048;
const SECRET_MAX_CHARS = 1_000;
const OPINIONS_MAX_COUNT = 20;
export const MODELS_MAX_COUNT = 200;
const USAGE_ROWS_MAX_COUNT = 2_000;
const LAST_CHARS_SHOWN = 4;

// Building blocks
const v = z.literal(1);
/** Also keeps an address out of a field that only names something. */
const id = z.string().regex(/^[\w-]{1,128}$/);
const tabId = z.int().nonnegative();
const count = z.int().nonnegative();
const text = (maxChars: number) => z.string().max(maxChars);
const filledText = (maxChars: number) => z.string().min(1).max(maxChars);
const label = filledText(LABEL_MAX_CHARS);
const webAddress = z.url({ protocol: /^https?$/ }).max(ADDRESS_MAX_CHARS);
const moment = z.iso.datetime().max(LABEL_MAX_CHARS);
const day = z.iso.date();
const nothing = z.strictObject({});

const isDistinct = (values: readonly unknown[]) => new Set(values).size === values.length;

// Text from a page, a selection or the clipboard
/** What is sent is what the user can see, whoever has put the text together. */
const visible = (maxChars: number) => text(maxChars).overwrite(visibleText);
/** Roles stand in for names, so a name cannot leave the page script in this field (SR-25). */
const role = z.string().regex(/^(?:Author|Commenter(?: \d{1,3})?)$/);

export const postContext = z.strictObject({
  origin: z.enum(["page", "selection", "pasted"]),
  /** The post. Empty only for a reply whose post is not visible. */
  text: visible(PASTED_TEXT_MAX_CHARS),
  /** The comment that is being answered. */
  target: z
    .strictObject({ role: role.nullable(), text: visible(PASTED_TEXT_MAX_CHARS).min(1) })
    .nullable(),
  comments: z
    .array(z.strictObject({ role, text: visible(COMMENT_MAX_CHARS).min(1) }))
    .max(COMMENTS_MAX_COUNT),
  isShortened: z.boolean(),
  hasMedia: z.boolean(),
});

/**
 * Text that the user has sent to the panel, and that no draft was made from yet. It waits beside the
 * work of the tab, so that it cannot replace drafts. `source` is null if it came from a page with
 * private messages: then Luddy has not kept it.
 */
const incoming = z.strictObject({
  incomingId: id,
  tab: z.enum(["draft", "research"]),
  source: postContext.nullable(),
});

const draftTask = z.enum(["comment", "reply"]);

const hasTextForTask = (job: {
  task: z.infer<typeof draftTask>;
  source: z.infer<typeof postContext>;
}) => (job.task === "reply" ? job.source.target !== null : job.source.text !== "");

// Drafts
export const DRAFT_ANGLES = ["insight", "question", "counterpoint"] as const;
export const DRAFT_TONES = ["warmer", "more-direct", "more-formal", "more-casual"] as const;

const angle = z.enum(DRAFT_ANGLES);
const draft = z.strictObject({
  draftId: id,
  angle,
  text: filledText(DRAFT_MAX_CHARS),
  /** It had words of a writing sample when the model wrote it. Missing: none. */
  quotesSample: z.literal(true).optional(),
});
/** The user may write more than LinkedIn takes; the screen says so, and nothing is cut. */
const editedText = filledText(SENT_TEXT_MAX_CHARS);
const draftChange = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("shorten") }),
  z.strictObject({ kind: z.literal("tone"), tone: z.enum(DRAFT_TONES) }),
]);
const threeAngles = (drafts: readonly { angle: string }[]) =>
  drafts.length === DRAFT_ANGLES.length && isDistinct(drafts.map((item) => item.angle));

// Research
const source = z.strictObject({
  sourceId: id,
  title: label,
  url: webAddress,
  date: day.nullable(),
});
const sources = z.array(source).max(SOURCES_PER_CLAIM_MAX_COUNT);
const claimBase = { claimId: id, text: filledText(SENTENCES_MAX_CHARS) };
const query = filledText(SEARCH_QUERY_MAX_CHARS);

/** A verdict cannot be written down without a source (SR-13). */
const verdict = z.strictObject({
  ...claimBase,
  status: z.enum(["supported", "disputed", "mixed"]),
  reason: filledText(SENTENCES_MAX_CHARS),
  /** The provider whose model wrote what the verdict rests on. Null: words of the pages themselves. */
  summarisedBy: providerType.nullable(),
  sources: z.tuple([source], source).refine((list) => list.length <= SOURCES_PER_CLAIM_MAX_COUNT),
});
const insufficient = z.strictObject({
  ...claimBase,
  status: z.literal("insufficient"),
  query,
  /** Pages that were read and did not settle the claim. */
  sources,
});
/** The job stopped before this claim. "Check this claim" needs the query. */
const notChecked = z.strictObject({ ...claimBase, status: z.literal("not-checked"), query });
/** No search ran. This type has no reason and no source, so it cannot hold a verdict. */
const notVerified = z.strictObject({ ...claimBase, status: z.literal("not-verified"), query });

const checkedClaim = z.discriminatedUnion("status", [verdict, insufficient, notChecked]);

const summaryFields = {
  summary: filledText(SENTENCES_MAX_CHARS),
  opinions: z.array(filledText(SENTENCES_MAX_CHARS)).max(OPINIONS_MAX_COUNT),
};
/** For the line at the end of the results (RS-17). `null`: the provider did not say. */
const callCounts = z.strictObject({ aiRequests: count, searches: count.nullable() });
const researchBase = {
  researchId: id,
  ...summaryFields,
  inputShortened: z.boolean(),
  usage: callCounts,
};
const researchResult = z.discriminatedUnion("mode", [
  z.strictObject({
    mode: z.literal("search"),
    ...researchBase,
    claims: z.array(checkedClaim).max(CLAIMS_MAX_COUNT),
  }),
  z.strictObject({
    mode: z.literal("claims-only"),
    ...researchBase,
    claims: z.array(notVerified).max(CLAIMS_MAX_COUNT),
    /** True if a search was asked for and failed (AC-014d). */
    searchFailed: z.boolean(),
  }),
]);

// Jobs: the port named `job`
const jobBase = { v, requestId: id, destinationId: id };
/** The notice that only a part of the text is used stood on the screen (R-031). */
const partNotice = { isPartKnown: z.boolean().optional() };
const draftFields = {
  kind: z.literal("draft"),
  task: draftTask,
  source: postContext,
  ...partNotice,
  /** The set with edits that the user gives up for the new one (AC-006c). */
  replaces: id.optional(),
};
const adjustFields = {
  kind: z.literal("adjust"),
  draftId: id,
  text: editedText,
  change: draftChange,
  source: postContext,
  ...partNotice,
};
const MISSING_TEXT = "a comment needs the post, a reply needs its target";

/** The page's tab is taken from the sender, so a page cannot name another one. */
export const pageJobRequest = z.discriminatedUnion("kind", [
  z.strictObject({ ...jobBase, ...draftFields }).refine(hasTextForTask, MISSING_TEXT),
  z.strictObject({ ...jobBase, ...adjustFields }),
]);

export const panelJobRequest = z.discriminatedUnion("kind", [
  z
    .strictObject({
      ...{ ...jobBase, tabId, ...draftFields },
      /** Findings for the drafts (FR-27). No part of LinkedIn's page can hand them over. */
      intentId: id.optional(),
    })
    .refine(hasTextForTask, MISSING_TEXT),
  z.strictObject({ ...jobBase, tabId, ...adjustFields }),
  z.strictObject({
    ...jobBase,
    tabId,
    kind: z.literal("research"),
    mode: z.enum(["search", "claims-only"]),
    source: postContext,
    ...partNotice,
    /** The set with edits, made from another text, that the user gives up (AC-006c). */
    replaces: id.optional(),
  }),
  z.strictObject({
    ...jobBase,
    tabId,
    kind: z.literal("check-claim"),
    researchId: id,
    claimId: id,
  }),
]);

const testTarget = z.union([providerType, searchServiceId]);

export const appJobRequest = z.strictObject({
  ...jobBase,
  kind: z.literal("test"),
  target: testTarget,
});

const model = z.strictObject({ name: label, runs: z.enum(["local", "cloud"]) });

const jobResult = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("draft"),
    setId: id,
    drafts: z.array(draft).refine(threeAngles, "needs one draft for each angle"),
    /** Source links that had no room in a comment. Missing: none. */
    linksLeftOut: count.optional(),
  }),
  z.strictObject({ kind: z.literal("adjust"), draft }),
  z.strictObject({ kind: z.literal("research"), research: researchResult }),
  z.strictObject({
    kind: z.literal("check-claim"),
    researchId: id,
    claim: checkedClaim,
    usage: callCounts,
  }),
  z.strictObject({
    kind: z.literal("test"),
    target: testTarget,
    /** Only from a provider that lists its models. */
    models: z.array(model).max(MODELS_MAX_COUNT).optional(),
  }),
]);

export const JOB_STEPS = [
  "drafting",
  "adjusting",
  "testing",
  "reading",
  "finding-claims",
  "searching",
  "comparing",
] as const;

const eventBase = { v, requestId: id };

export const jobEvent = z.discriminatedUnion("type", [
  z.strictObject({ ...eventBase, type: z.literal("heartbeat") }),
  z.strictObject({
    ...eventBase,
    type: z.literal("progress"),
    step: z.enum(JOB_STEPS),
    done: count.optional(),
    total: count.optional(),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal("summary"),
    ...summaryFields,
    claimCount: count.max(CLAIMS_MAX_COUNT),
  }),
  z.strictObject({
    ...eventBase,
    type: z.literal("claim"),
    claim: z.union([checkedClaim, notVerified]),
  }),
  z.strictObject({ ...eventBase, type: z.literal("result"), result: jobResult }),
  z.strictObject({ ...eventBase, type: z.literal("error"), error: appError }),
]);

// Settings, keys and voice
const accessMode = z.enum(["in-page", "side-panel"]);
const searchSource = z.union([z.literal("native"), searchServiceId, z.literal("none")]);
/** Who runs the searches: the company of the provider in use, or a search service. */
const searchingService = z.union([providerType, searchServiceId]);
const secretId = z.enum([
  ...PROVIDER_TYPES.map((type) => `provider:${type}` as const),
  ...searchServiceId.options.map((service) => `search:${service}` as const),
]);
const keyMode = z.enum(["stored", "session"]);
const lastChars = z.string().max(LAST_CHARS_SHOWN);

/** What may be shown about a key. `gone`: a session key after Chrome was closed. */
const secretInfo = z.strictObject({
  id: secretId,
  status: z.enum(["ok", "damaged", "gone"]),
  keyMode,
  last4: lastChars,
});

export const VOICE_TONES = ["warm", "direct", "formal", "conversational"] as const;

/** RS-20. `null` in the voice stands for "Same as the post". */
export const DRAFT_LANGUAGES = [
  "ar",
  "zh-Hans",
  "zh-Hant",
  "da",
  "nl",
  "en",
  "fi",
  "fr",
  "de",
  "hi",
  "id",
  "it",
  "ja",
  "ko",
  "no",
  "pl",
  "pt",
  "ru",
  "es",
  "sv",
  "th",
  "tr",
  "uk",
  "vi",
] as const;

export const voiceProfile = z.strictObject({
  tone: z.enum(VOICE_TONES).nullable(),
  expertise: text(EXPERTISE_MAX_CHARS),
  language: z.enum(DRAFT_LANGUAGES).nullable(),
  avoidPhrases: z.array(filledText(AVOID_PHRASE_MAX_CHARS)).max(AVOID_PHRASES_MAX_COUNT),
  samples: z.array(filledText(WRITING_SAMPLE_MAX_CHARS)).max(WRITING_SAMPLES_MAX_COUNT),
});

// What a screen may know
const destination = z.strictObject({
  destinationId: id,
  providerLabel: label,
  model: label,
  draftText: filledText(SENTENCES_MAX_CHARS),
  researchText: filledText(SENTENCES_MAX_CHARS),
  icon: z.enum(["cloud", "device", "unknown"]),
});
/** How much text fits, so that the notice appears before sending (architecture §7.4). */
const textBudget = z.strictObject({ maxChars: count, maxBytes: count.nullable() });

/** What the trigger script can say about a page with an address that it may look at. */
const pageReport = z.enum(["supported", "unrecognised"]);

const publicState = z.strictObject({
  /** `outdated`: the disclosure has changed since the user agreed. */
  consent: z.enum(["given", "missing", "outdated"]),
  mode: accessMode.nullable(),
  page: z.enum([...pageReport.options, "messaging", "unknown"]),
  destination: destination.nullable(),
  textBudget: textBudget.nullable(),
  /** The room that each writing sample takes in a request. Their text stays with the app page. */
  sampleBytes: z.array(count).max(WRITING_SAMPLES_MAX_COUNT),
  search: z.strictObject({
    source: searchSource,
    /** Null: nobody. The notice is accepted for this one only (R-014). */
    service: searchingService.nullable(),
    label: label.nullable(),
    needsNotice: z.boolean(),
  }),
});

const workspace = z.strictObject({
  task: draftTask,
  source: postContext,
  draftSet: z
    .strictObject({
      setId: id,
      isUsed: z.boolean(),
      /** What code wrote below each draft. A model never gets these addresses. */
      links: z
        .strictObject({
          added: z.array(z.string().max(ADDRESS_MAX_CHARS)).max(CLAIMS_MAX_COUNT),
          leftOut: count,
        })
        .optional(),
      drafts: z
        .array(draft.extend({ editedText: editedText.nullable() }))
        .refine(threeAngles, "needs one draft for each angle"),
    })
    .nullable(),
  research: researchResult.nullable(),
  /** The text of the research, if the drafts have been made from another one since. */
  researchSource: postContext.optional(),
});

export const USAGE_EVENTS = [
  "installed",
  "provider_connected",
  "suggestions_shown",
  "research_shown",
  "draft_inserted",
  "draft_copied",
  "request_completed",
  "request_failed",
] as const;

const usageCount = z.strictObject({
  date: day,
  event: z.enum(USAGE_EVENTS),
  providerType: providerType.nullable(),
  outcome: z.string().regex(/^[a-z0-9_]{1,40}$/),
  count,
});

const storedProviders = z
  .array(z.strictObject({ provider: providerType, model: label, baseUrl: webAddress }))
  .max(PROVIDER_TYPES.length);
const storedData = z.strictObject({
  secrets: z.array(secretInfo).max(secretId.options.length),
  /** Entered and stored, but no test has made them the ones that Luddy uses. */
  triedSecrets: z.array(secretInfo).max(secretId.options.length),
  /** Null: nothing is stored. Not the answer of `settings.get`, which needs consent. */
  settings: z
    .strictObject({
      mode: accessMode.nullable(),
      activeProvider: providerType.nullable(),
      searchSource,
      providers: storedProviders,
      triedProviders: storedProviders,
    })
    .nullable(),
  searchNoticeAcceptedFor: searchingService.nullable(),
  voice: z.enum(["ok", "damaged", "none"]),
  consent: z.strictObject({ version: count, agreedAt: moment }).nullable(),
  installedAt: moment.nullable(),
  activatedWithin24h: z.enum(["yes", "no", "unset"]),
  /** The user has deleted the flag, so it stays unset. */
  isFlagDeleted: z.boolean(),
  usage: z.array(usageCount).max(USAGE_ROWS_MAX_COUNT),
  /** Records that are there and cannot be read. They can be deleted all the same. */
  damaged: z.array(z.enum(["settings", "consent", "activation", "usage"])).max(4),
});

/** The setup pages that a page script may ask for. A closed list, so it cannot name an address. */
const setupRoute = z.enum([
  "consent",
  "mode",
  "connect",
  "providers",
  ...PROVIDER_TYPES.map((type) => `providers/${type}` as const),
]);

/** A provider as the settings show it, with what may be known about its key. */
const providerEntry = z.strictObject({
  provider: providerType,
  model: label,
  baseUrl: webAddress,
  lastTestedAt: moment.nullable(),
  secret: secretInfo.nullable(),
});

const claimIds = z.array(id).min(1).max(CLAIMS_MAX_COUNT).refine(isDistinct, "names a claim twice");

// One-shot messages
const message = <Type extends string, Fields extends z.core.$ZodLooseShape>(
  type: Type,
  fields: Fields,
) => z.strictObject({ v, type: z.literal(type), ...fields });

const fromApp = <Type extends string, Fields extends z.core.$ZodLooseShape>(
  type: Type,
  fields: Fields,
) => ({ app: message(type, fields) });

/** Each message with the senders that may use it, what they send, and the data in the answer. */
export const MESSAGES = {
  "state.get": {
    requests: { panel: message("state.get", { tabId }), app: message("state.get", {}) },
    response: publicState,
  },
  "worker.health": {
    requests: { panel: message("worker.health", {}), app: message("worker.health", {}) },
    response: z.strictObject({
      version: label,
      parts: z.strictObject({
        searchServices: z.array(searchServiceId).max(searchServiceId.options.length),
        gemini: z.boolean(),
        inPage: z.boolean(),
      }),
      storage: z.enum(["ok", "unreadable"]),
    }),
  },

  "page.view-state": {
    requests: { page: message("page.view-state", {}) },
    response: z.strictObject({
      destination: destination.nullable(),
      textBudget: textBudget.nullable(),
    }),
  },
  "page.activate": { requests: { page: message("page.activate", {}) }, response: nothing },
  /** Whether the page has posts that Luddy knows (R-024). No word of the page is in it. */
  "page.report": {
    requests: { page: message("page.report", { page: pageReport }) },
    response: nothing,
  },
  "page.open-panel": {
    requests: {
      page: message("page.open-panel", { tab: z.enum(["draft", "research"]), source: postContext }),
    },
    response: nothing,
  },
  "page.open-setup": {
    requests: { page: message("page.open-setup", { route: setupRoute }) },
    response: nothing,
  },

  "panel.draft-from-findings": {
    requests: {
      panel: message("panel.draft-from-findings", {
        tabId,
        researchId: id,
        claimIds,
        includeLinks: z.boolean(),
      }),
    },
    response: z.strictObject({ intentId: id }),
  },
  "draft.used": {
    requests: {
      page: message("draft.used", { setId: id, how: z.enum(["insert", "copy"]) }),
      panel: message("draft.used", { tabId, setId: id, how: z.literal("copy") }),
    },
    response: nothing,
  },
  "workspace.get": {
    requests: { panel: message("workspace.get", { tabId }) },
    response: z.strictObject({ workspace: workspace.nullable(), incoming: incoming.nullable() }),
  },
  "workspace.save-edit": {
    requests: {
      page: message("workspace.save-edit", { setId: id, draftId: id, text: editedText }),
      panel: message("workspace.save-edit", { tabId, setId: id, draftId: id, text: editedText }),
    },
    response: nothing,
  },
  "workspace.discard": {
    requests: { panel: message("workspace.discard", { tabId }) },
    response: nothing,
  },

  "consent.agree": {
    requests: fromApp("consent.agree", { disclosureVersion: count }),
    response: nothing,
  },
  "consent.withdraw": { requests: fromApp("consent.withdraw", {}), response: nothing },
  "mode.set": { requests: fromApp("mode.set", { mode: accessMode }), response: nothing },

  "settings.get": {
    requests: fromApp("settings.get", {}),
    response: z.strictObject({
      activeProvider: providerType.nullable(),
      searchSource,
      providers: z
        .array(
          /** Where its text goes, as in the destination line. */
          providerEntry.extend({ place: destination.shape.icon }),
        )
        .max(PROVIDER_TYPES.length),
      /** What was entered and has not passed a test. The next test uses it, and nothing else does. */
      tried: z.array(providerEntry).max(PROVIDER_TYPES.length),
      searchSecrets: z.array(secretInfo).max(searchServiceId.options.length),
      /** Entered, and not yet tested well. */
      triedSearchSecrets: z.array(secretInfo).max(searchServiceId.options.length),
    }),
  },
  /** The address rules of SR-16 are checked where the settings are saved. */
  "settings.save-provider": {
    requests: fromApp("settings.save-provider", {
      provider: providerType,
      model: label,
      baseUrl: webAddress,
    }),
    /**
     * Where a request to this provider goes now, for its connection test. `state.get` names only the
     * active provider, and a job runs only for the destination that its screen was told.
     */
    response: z.strictObject({ destination: destination.nullable() }),
  },
  /** The models that an Ollama at this address has. No text of the user is in the question. */
  "settings.list-models": {
    requests: fromApp("settings.list-models", { baseUrl: webAddress }),
    response: z.strictObject({ models: z.array(model).max(MODELS_MAX_COUNT) }),
  },
  "settings.use-provider": {
    requests: fromApp("settings.use-provider", { provider: providerType }),
    response: nothing,
  },
  "settings.remove-provider": {
    requests: fromApp("settings.remove-provider", {
      provider: providerType,
      /** Drops what was entered and never worked, and keeps the setup that works. */
      onlyTried: z.literal(true).optional(),
    }),
    response: nothing,
  },
  "settings.set-search-source": {
    requests: fromApp("settings.set-search-source", { source: searchSource }),
    response: nothing,
  },
  "settings.accept-search-notice": {
    requests: {
      panel: message("settings.accept-search-notice", { service: searchingService }),
    },
    response: nothing,
  },

  /** Write-only: no answer holds more of a key than its last four characters. */
  "secret.set": {
    requests: fromApp("secret.set", {
      id: secretId,
      value: filledText(SECRET_MAX_CHARS),
      keyMode,
      /** The address that the user entered the key for. Needed for a provider (SR-9). */
      baseUrl: webAddress.optional(),
    }),
    response: z.strictObject({ last4: lastChars }),
  },
  "secret.delete": { requests: fromApp("secret.delete", { id: secretId }), response: nothing },

  "voice.get": {
    requests: fromApp("voice.get", {}),
    response: z.strictObject({
      status: z.enum(["ok", "damaged", "none"]),
      voice: voiceProfile.nullable(),
    }),
  },
  "voice.save": { requests: fromApp("voice.save", { voice: voiceProfile }), response: nothing },
  "voice.delete": { requests: fromApp("voice.delete", {}), response: nothing },

  "data.list": { requests: fromApp("data.list", {}), response: storedData },
  /** Keys and the voice have their own delete messages. */
  "data.delete": {
    requests: fromApp("data.delete", {
      item: z.enum(["settings", "consent", "usage", "activation", "install-time"]),
    }),
    response: nothing,
  },
  "data.delete-all": { requests: fromApp("data.delete-all", {}), response: nothing },
} as const;

/** Sent after every state write. It has no other field, so a page learns nothing from it (RS-03). */
export const stateChanged = z.strictObject({ v, type: z.literal("state.changed") });

export type MessageType = keyof typeof MESSAGES;
export type Sender = "page" | "panel" | "app";

/** The whole answer to a message: its data, or an error. */
export const responseTo = <Type extends MessageType>(type: Type) =>
  z.discriminatedUnion("ok", [
    z.strictObject({ v, ok: z.literal(true), data: MESSAGES[type].response }),
    z.strictObject({ v, ok: z.literal(false), error: appError }),
  ]);

type RequestSchemas<Type extends MessageType> = (typeof MESSAGES)[Type]["requests"];

/** What this sender may send with this type, or `never`. */
export type RequestFrom<From extends Sender, Type extends MessageType> =
  RequestSchemas<Type> extends Record<From, infer Schema extends z.ZodType>
    ? z.infer<Schema>
    : never;
export type ResponseData<Type extends MessageType> = z.infer<(typeof MESSAGES)[Type]["response"]>;

export type PostContext = z.infer<typeof postContext>;
export type DraftChange = z.infer<typeof draftChange>;
export type Draft = z.infer<typeof draft>;
export type Source = z.infer<typeof source>;
export type CheckedClaim = z.infer<typeof checkedClaim>;
export type UnverifiedClaim = z.infer<typeof notVerified>;
export type ResearchResult = z.infer<typeof researchResult>;
export type PageJobRequest = z.infer<typeof pageJobRequest>;
export type PanelJobRequest = z.infer<typeof panelJobRequest>;
export type AppJobRequest = z.infer<typeof appJobRequest>;
export type JobRequest = PageJobRequest | PanelJobRequest | AppJobRequest;
export type JobResult = z.infer<typeof jobResult>;
export type JobEvent = z.infer<typeof jobEvent>;
export type JobStep = (typeof JOB_STEPS)[number];
export type SearchingService = z.infer<typeof searchingService>;
export type Destination = z.infer<typeof destination>;
export type TextBudget = z.infer<typeof textBudget>;
export type Incoming = z.infer<typeof incoming>;
export type PublicState = z.infer<typeof publicState>;
export type ProviderEntry = z.infer<typeof providerEntry>;
export type Workspace = z.infer<typeof workspace>;
export type VoiceProfile = z.infer<typeof voiceProfile>;
export type SecretId = z.infer<typeof secretId>;
export type SecretInfo = z.infer<typeof secretInfo>;
export type UsageCount = z.infer<typeof usageCount>;
export type StoredData = z.infer<typeof storedData>;
