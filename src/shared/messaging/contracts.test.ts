import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  DRAFT_MAX_CHARS,
  PASTED_TEXT_MAX_CHARS,
  WRITING_SAMPLE_MAX_CHARS,
} from "@/shared/config/limits";
import {
  appJobRequest,
  jobEvent,
  MESSAGES,
  type MessageType,
  pageJobRequest,
  panelJobRequest,
  responseTo,
  stateChanged,
} from "./contracts";
import { appError, ERROR_CODES, POLICY_REASONS } from "./errors";

const TOO_LONG = "x".repeat(PASTED_TEXT_MAX_CHARS + 1);
const TAB = { tabId: 7 };
const JOB = { v: 1, requestId: "request-1", destinationId: "destination-1" };
const EVENT = { v: 1, requestId: "request-1" };

const source = {
  origin: "page",
  text: "Remote teams ship 50 percent faster.",
  comments: [{ role: "Commenter 1", text: "Is there a source?" }],
  target: { role: "Commenter 1", text: "Is there a source?" },
  isShortened: false,
  hasMedia: false,
};
const drafts = [
  { draftId: "draft-1", angle: "insight", text: "One point" },
  { draftId: "draft-2", angle: "question", text: "Which teams?" },
  { draftId: "draft-3", angle: "counterpoint", text: "It depends" },
];
const page = {
  sourceId: "source-1",
  title: "A study",
  url: "https://example.invalid/study",
  date: "2026-03-12",
};
const claim = { claimId: "claim-1", text: "Remote teams ship 50 percent faster" };
const verdict = {
  ...claim,
  status: "disputed",
  reason: "The source says 20.",
  summarisedBy: null,
  sources: [page],
};
const notVerified = { ...claim, status: "not-verified", query: "remote team delivery speed" };
const research = {
  mode: "search",
  researchId: "research-1",
  summary: "A post about remote teams.",
  opinions: ["Offices are over."],
  claims: [
    verdict,
    { ...claim, status: "insufficient", query: "remote teams", sources: [] },
    { ...claim, status: "not-checked", query: "remote teams" },
  ],
  inputShortened: false,
  usage: { aiRequests: 6, searches: 5 },
};
const claimsOnly = {
  ...research,
  mode: "claims-only",
  claims: [notVerified],
  searchFailed: false,
  usage: { aiRequests: 1, searches: 0 },
};
const destination = {
  destinationId: "destination-1",
  providerLabel: "OpenAI",
  model: "a-model",
  draftText: "Sends to OpenAI, a-model.",
  researchText: "Sends to OpenAI, a-model.",
  icon: "cloud",
};
const textBudget = { maxChars: 12_000, maxBytes: null };
const voice = {
  tone: "warm",
  expertise: "Logistics",
  language: "fr",
  avoidPhrases: ["game changer"],
  samples: ["A sample of my writing."],
};

type Sample = readonly [name: string, schema: z.ZodType, value: Record<string, unknown>];

const JOBS: Sample[] = [
  ["page draft", pageJobRequest, { ...JOB, kind: "draft", task: "comment", source }],
  [
    "page adjust",
    pageJobRequest,
    {
      ...JOB,
      kind: "adjust",
      draftId: "draft-1",
      text: "One point",
      change: { kind: "tone", tone: "warmer" },
      source,
    },
  ],
  ["panel draft", panelJobRequest, { ...JOB, ...TAB, kind: "draft", task: "reply", source }],
  [
    "panel adjust",
    panelJobRequest,
    {
      ...JOB,
      ...TAB,
      kind: "adjust",
      draftId: "draft-1",
      text: "One",
      change: { kind: "shorten" },
      source,
    },
  ],
  [
    "research",
    panelJobRequest,
    { ...JOB, ...TAB, kind: "research", mode: "search", source, isPartKnown: true },
  ],
  [
    "check claim",
    panelJobRequest,
    { ...JOB, ...TAB, kind: "check-claim", researchId: "research-1", claimId: "claim-1" },
  ],
  ["test", appJobRequest, { ...JOB, kind: "test", target: "openai" }],
  ["search service test", appJobRequest, { ...JOB, kind: "test", target: "tavily" }],
];

const EVENTS: Sample[] = [
  ["heartbeat", jobEvent, { ...EVENT, type: "heartbeat" }],
  ["progress", jobEvent, { ...EVENT, type: "progress", step: "comparing", done: 2, total: 5 }],
  [
    "summary",
    jobEvent,
    { ...EVENT, type: "summary", summary: "Short.", opinions: ["Nice."], claimCount: 2 },
  ],
  ["claim", jobEvent, { ...EVENT, type: "claim", claim: verdict }],
  [
    "draft result",
    jobEvent,
    { ...EVENT, type: "result", result: { kind: "draft", setId: "set-1", drafts } },
  ],
  [
    "adjust result",
    jobEvent,
    { ...EVENT, type: "result", result: { kind: "adjust", draft: drafts[0] } },
  ],
  [
    "research result",
    jobEvent,
    { ...EVENT, type: "result", result: { kind: "research", research } },
  ],
  [
    "claims-only result",
    jobEvent,
    { ...EVENT, type: "result", result: { kind: "research", research: claimsOnly } },
  ],
  [
    "check-claim result",
    jobEvent,
    {
      ...EVENT,
      type: "result",
      result: {
        kind: "check-claim",
        researchId: "research-1",
        claim: verdict,
        usage: { aiRequests: 2, searches: null },
      },
    },
  ],
  [
    "test result",
    jobEvent,
    {
      ...EVENT,
      type: "result",
      result: { kind: "test", target: "ollama", models: [{ name: "a", runs: "local" }] },
    },
  ],
  [
    "error",
    jobEvent,
    { ...EVENT, type: "error", error: { code: "E1", reason: "http_401", provider: "openai" } },
  ],
];

const secretInfo = { id: "provider:openai", status: "ok", keyMode: "stored", last4: "wxyz" };

/** One sample for each type and sender, and one for each answer. */
const ONE_SHOT: Record<
  MessageType,
  { requests: Record<string, Record<string, unknown>>; response: Record<string, unknown> }
> = {
  "state.get": {
    requests: { panel: TAB, app: {} },
    response: {
      consent: "given",
      mode: "side-panel",
      page: "unknown",
      destination,
      textBudget,
      sampleBytes: [2_002, 40],
      search: { source: "native", service: "openai", label: "OpenAI", needsNotice: true },
    },
  },
  "worker.health": {
    requests: { panel: {}, app: {} },
    response: {
      version: "0.1.0",
      parts: { searchServices: ["tavily"], gemini: true, inPage: true },
      storage: "ok",
    },
  },
  "page.view-state": {
    requests: { page: {} },
    response: { destination, textBudget },
  },
  "page.activate": { requests: { page: {} }, response: {} },
  "page.report": { requests: { page: { page: "supported" } }, response: {} },
  "page.open-panel": { requests: { page: { tab: "research", source } }, response: {} },
  "page.open-setup": { requests: { page: { route: "providers/openai" } }, response: {} },
  "panel.draft-from-findings": {
    requests: {
      panel: { ...TAB, researchId: "research-1", claimIds: ["claim-1"], includeLinks: false },
    },
    response: { intentId: "intent-1" },
  },
  "draft.used": {
    requests: {
      page: { setId: "set-1", how: "insert" },
      panel: { ...TAB, setId: "set-1", how: "copy" },
    },
    response: {},
  },
  "workspace.get": {
    requests: { panel: TAB },
    response: {
      incoming: { incomingId: "incoming-1", tab: "draft", source: null },
      workspace: {
        task: "comment",
        source,
        draftSet: {
          setId: "set-1",
          isUsed: false,
          drafts: drafts.map((draft) => ({ ...draft, editedText: null })),
        },
        research,
      },
    },
  },
  "workspace.save-edit": {
    requests: {
      page: { setId: "set-1", draftId: "draft-1", text: "Mine" },
      panel: { ...TAB, setId: "set-1", draftId: "draft-1", text: "Mine" },
    },
    response: {},
  },
  "workspace.discard": { requests: { panel: TAB }, response: {} },
  "consent.agree": { requests: { app: { disclosureVersion: 1 } }, response: {} },
  "consent.withdraw": { requests: { app: {} }, response: {} },
  "mode.set": { requests: { app: { mode: "in-page" } }, response: {} },
  "settings.get": {
    requests: { app: {} },
    response: {
      activeProvider: "openai",
      searchSource: "none",
      providers: [
        {
          provider: "openai",
          model: "a-model",
          baseUrl: "https://api.example.invalid/v1",
          lastTestedAt: "2026-12-23T10:00:00.000Z",
          secret: secretInfo,
          place: "cloud",
        },
      ],
      tried: [
        {
          provider: "ollama",
          model: "a-model",
          baseUrl: "http://localhost:11434",
          lastTestedAt: null,
          secret: null,
        },
      ],
      searchSecrets: [{ ...secretInfo, id: "search:tavily" }],
      triedSearchSecrets: [],
    },
  },
  "settings.save-provider": {
    requests: {
      app: { provider: "compatible", model: "a-model", baseUrl: "http://localhost:8080/v1" },
    },
    response: { destination },
  },
  "settings.list-models": {
    requests: { app: { baseUrl: "http://localhost:11434" } },
    response: { models: [{ name: "a-model", runs: "local" }] },
  },
  "settings.use-provider": {
    requests: { app: { provider: "ollama" } },
    response: {},
  },
  "settings.remove-provider": {
    requests: { app: { provider: "ollama", onlyTried: true } },
    response: {},
  },
  "settings.set-search-source": { requests: { app: { source: "tavily" } }, response: {} },
  "settings.accept-search-notice": { requests: { panel: { service: "openai" } }, response: {} },
  "secret.set": {
    requests: {
      app: {
        id: "provider:openai",
        value: "not-a-real-key",
        keyMode: "session",
        baseUrl: "https://api.example.invalid/v1",
      },
    },
    response: { last4: "wxyz" },
  },
  "secret.delete": { requests: { app: { id: "search:tavily" } }, response: {} },
  "voice.get": { requests: { app: {} }, response: { status: "ok", voice } },
  "voice.save": { requests: { app: { voice } }, response: {} },
  "voice.delete": { requests: { app: {} }, response: {} },
  "data.list": {
    requests: { app: {} },
    response: {
      secrets: [secretInfo],
      triedSecrets: [secretInfo],
      settings: {
        ...{ mode: "side-panel", activeProvider: "openai", searchSource: "native" },
        providers: [
          { provider: "openai", model: "a-model", baseUrl: "https://api.example.invalid" },
        ],
        triedProviders: [],
      },
      searchNoticeAcceptedFor: "openai",
      damaged: ["usage"],
      voice: "ok",
      consent: { version: 1, agreedAt: "2026-12-23T10:00:00.000Z" },
      installedAt: "2026-12-23T10:00:00.000Z",
      activatedWithin24h: "yes",
      isFlagDeleted: false,
      usage: [
        {
          date: "2026-12-23",
          event: "request_completed",
          providerType: "openai",
          outcome: "ok",
          count: 3,
        },
      ],
    },
  },
  "data.delete": { requests: { app: { item: "usage" } }, response: {} },
  "data.delete-all": { requests: { app: {} }, response: {} },
};

const REQUESTS: Sample[] = Object.entries(ONE_SHOT).flatMap(([type, { requests }]) =>
  Object.entries(requests).map(([sender, fields]): Sample => {
    const schemas: Partial<Record<string, z.ZodType>> = MESSAGES[type as MessageType].requests;
    const schema = schemas[sender];
    if (!schema) throw new Error(`${type} has no request from ${sender}`);
    return [`${type} from ${sender}`, schema, { v: 1, type, ...fields }];
  }),
);
const RESPONSES: Sample[] = Object.entries(ONE_SHOT).map(([type, { response }]) => [
  `answer to ${type}`,
  responseTo(type as MessageType),
  { v: 1, ok: true, data: response },
]);
const ALL: Sample[] = [
  ...JOBS,
  ...EVENTS,
  ...REQUESTS,
  ...RESPONSES,
  ["state.changed", stateChanged, { v: 1, type: "state.changed" }],
];

type Path = readonly (string | number)[];

/** Every place inside a value, with what is there. */
function placesIn(value: unknown, path: Path = []): { path: Path; value: unknown }[] {
  const inner =
    typeof value === "object" && value !== null
      ? Object.entries(value).flatMap(([key, child]) => placesIn(child, [...path, key]))
      : [];
  return [{ path, value }, ...inner];
}

/** A copy of the value with one place replaced. */
function replaceAt(value: unknown, [key, ...rest]: Path, replacement: unknown): unknown {
  if (key === undefined) return replacement;
  const copy = structuredClone(value) as Record<string | number, unknown>;
  copy[key] = replaceAt(copy[key], rest, replacement);
  return copy;
}

const isPlainObject = (value: unknown) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

describe("every schema", () => {
  it("has a sample for each message type and sender", () => {
    const expected = Object.entries(MESSAGES).map(([type, { requests }]) => [
      type,
      Object.keys(requests).sort(),
    ]);

    expect(
      Object.entries(ONE_SHOT).map(([type, { requests }]) => [type, Object.keys(requests).sort()]),
    ).toEqual(expected);
  });

  it.each(ALL)("%s: accepts a valid sample", (_name, schema, value) => {
    expect(schema.safeParse(value).error?.issues).toBeUndefined();
  });

  it.each(ALL)("%s: rejects an unknown key at every level", (_name, schema, value) => {
    const accepted = placesIn(value)
      .filter((place) => isPlainObject(place.value))
      .filter(
        ({ path, value: object }) =>
          schema.safeParse(replaceAt(value, path, { ...(object as object), extra: 1 })).success,
      );

    expect(accepted.map(({ path }) => path.join("."))).toEqual([]);
  });

  it.each(ALL)("%s: rejects oversized text in every field", (_name, schema, value) => {
    const accepted = placesIn(value)
      .filter((place) => typeof place.value === "string")
      .filter(({ path }) => schema.safeParse(replaceAt(value, path, TOO_LONG)).success);

    expect(accepted.map(({ path }) => path.join("."))).toEqual([]);
  });

  it.each(ALL)("%s: rejects an oversized list in every field", (_name, schema, value) => {
    const accepted = placesIn(value)
      .filter((place) => Array.isArray(place.value) && place.value.length > 0)
      .filter(({ path, value: list }) => {
        const [first] = list as unknown[];
        return schema.safeParse(replaceAt(value, path, Array(5_000).fill(first))).success;
      });

    expect(accepted.map(({ path }) => path.join("."))).toEqual([]);
  });

  it.each(ALL)("%s: rejects a wrong or missing version", (_name, schema, value) => {
    expect(schema.safeParse({ ...value, v: 2 }).success).toBe(false);
    expect(schema.safeParse({ ...value, v: undefined }).success).toBe(false);
  });
});

describe("messages from LinkedIn's page", () => {
  const PAGE_SCHEMAS: [string, z.ZodType][] = [
    ["job", pageJobRequest],
    ...Object.entries(MESSAGES).flatMap(([type, { requests }]): [string, z.ZodType][] =>
      "page" in requests ? [[type, requests.page]] : [],
    ),
  ];

  it.each(PAGE_SCHEMAS)(
    "%s: has no field for a URL, provider, model or prompt",
    (_name, schema) => {
      const found = JSON.stringify(schema.toJSONSchema()).matchAll(/"([A-Za-z]+)":\{/g);
      const fields = [...new Set([...found].map(([, field]) => field ?? ""))];

      expect(fields.length).toBeGreaterThan(0);
      expect(
        fields.filter((field) =>
          /url|provider|model|prompt|endpoint|origin$|address|tabId/i.test(field),
        ),
      ).toEqual(schema === pageJobRequest || _name === "page.open-panel" ? ["origin"] : []);
    },
  );

  it.each(["test", "research", "check-claim"])("cannot start the job %s", (kind) => {
    const job = [...JOBS].find(([, , value]) => value.kind === kind)?.[2];

    expect(pageJobRequest.safeParse({ ...job, tabId: undefined }).success).toBe(false);
  });

  it("cannot hand over findings: no part of the page uses them", () => {
    const draft = { ...JOB, kind: "draft", task: "comment", source, intentId: "intent-1" };

    expect(pageJobRequest.safeParse(draft).success).toBe(false);
    expect(panelJobRequest.safeParse({ ...draft, tabId: 7 }).success).toBe(true);
  });

  it("cannot name another tab", () => {
    const [, , draft] = JOBS[0] ?? [];

    expect(pageJobRequest.safeParse({ ...draft, tabId: 7 }).success).toBe(false);
  });

  it("cannot send a name in place of a role", () => {
    const comments = [{ role: "Jane Example", text: "Hello" }];
    const job = { ...JOB, kind: "draft", task: "comment", source: { ...source, comments } };

    expect(pageJobRequest.safeParse(job).success).toBe(false);
  });

  it.each(["https://example.invalid", "providers/unknown", "../app.html", "javascript:alert(1)"])(
    "cannot open %s as a setup page",
    (route) => {
      const { page: schema } = MESSAGES["page.open-setup"].requests;

      expect(schema.safeParse({ v: 1, type: "page.open-setup", route }).success).toBe(false);
    },
  );
});

describe("answers", () => {
  it.each(RESPONSES)("%s: has no field that can carry a key", (_name, schema, value) => {
    const fields = placesIn(value).flatMap(({ path }) => path.slice(-1).map(String));

    expect(fields.filter((field) => /^(key|apiKey|secretValue|value|token)$/i.test(field))).toEqual(
      [],
    );
    expect(schema.safeParse({ ...value, key: "not-a-real-key" }).success).toBe(false);
  });

  it("show no more than the last four characters of a key", () => {
    const schema = responseTo("secret.set");

    expect(schema.safeParse({ v: 1, ok: true, data: { last4: "vwxyz" } }).success).toBe(false);
  });

  it("carry an error in place of data", () => {
    const error = { code: "policy", reason: "consent_missing" };

    expect(responseTo("mode.set").safeParse({ v: 1, ok: false, error }).success).toBe(true);
    expect(responseTo("mode.set").safeParse({ v: 1, ok: false, data: {} }).success).toBe(false);
  });
});

describe("rules for the content of a job", () => {
  const draftFrom = (changes: object, task = "comment") =>
    pageJobRequest.safeParse({ ...JOB, kind: "draft", task, source: { ...source, ...changes } });

  it("a comment needs the text of the post", () => {
    expect(draftFrom({ text: "" }).success).toBe(false);
  });

  it("a reply needs its target, but not the post", () => {
    expect(draftFrom({ target: null }, "reply").success).toBe(false);
    expect(draftFrom({ text: "" }, "reply").success).toBe(true);
  });

  it("accepts the longest text that the user may paste", () => {
    expect(draftFrom({ text: "x".repeat(PASTED_TEXT_MAX_CHARS) }).success).toBe(true);
  });

  it("keeps Arabic, Chinese and emoji unchanged", () => {
    const text = "مرحبا 你好 👩🏽‍💻\nline two";

    expect(draftFrom({ text }).data).toMatchObject({ source: { text } });
  });
});

describe("rules for results", () => {
  it("a claim that was not checked keeps its query, so that it can be checked later", () => {
    const usage = { aiRequests: 1, searches: null };
    const result = (claim: object) => ({ kind: "check-claim", researchId: "r", claim, usage });
    const waiting = { claimId: "c", text: "A claim.", status: "not-checked" };

    expect(resultWith(result({ ...waiting, query: "a claim" }))).toBe(true);
    expect(resultWith(result(waiting))).toBe(false);
  });

  const resultWith = (result: object) =>
    jobEvent.safeParse({ ...EVENT, type: "result", result }).success;

  it("a set has three drafts with three different angles", () => {
    const [first, second] = drafts;

    expect(resultWith({ kind: "draft", setId: "s", drafts: drafts.slice(0, 2) })).toBe(false);
    expect(resultWith({ kind: "draft", setId: "s", drafts: [first, second, second] })).toBe(false);
  });

  it("a new draft is not longer than LinkedIn allows", () => {
    const tooLong = { ...drafts[0], text: "x".repeat(DRAFT_MAX_CHARS + 1) };

    expect(resultWith({ kind: "adjust", draft: tooLong })).toBe(false);
  });

  it.each(["supported", "disputed", "mixed"])("%s needs a source", (status) => {
    const claims = [{ ...verdict, status, sources: [] }];

    expect(resultWith({ kind: "research", research: { ...research, claims } })).toBe(false);
  });

  it("claims only cannot hold a verdict", () => {
    const attempts = [
      verdict,
      { ...notVerified, status: "supported" },
      { ...notVerified, sources: [page] },
    ];

    for (const attempt of attempts) {
      const result = { kind: "research", research: { ...claimsOnly, claims: [attempt] } };
      expect(resultWith(result)).toBe(false);
    }
  });

  it.each(["javascript:alert(1)", "data:text/html,x", "file:///etc/hosts"])(
    "a source cannot have the address %s",
    (url) => {
      const claims = [{ ...verdict, sources: [{ ...page, url }] }];

      expect(resultWith({ kind: "research", research: { ...research, claims } })).toBe(false);
    },
  );
});

describe("voice and findings", () => {
  it("limits a writing sample", () => {
    const { app: schema } = MESSAGES["voice.save"].requests;
    const save = (samples: string[]) =>
      schema.safeParse({ v: 1, type: "voice.save", voice: { ...voice, samples } }).success;

    expect(save(["x".repeat(WRITING_SAMPLE_MAX_CHARS)])).toBe(true);
    expect(save(["x".repeat(WRITING_SAMPLE_MAX_CHARS + 1)])).toBe(false);
    expect(save(["a", "b", "c", "d"])).toBe(false);
  });

  it("takes 1 to 5 different findings", () => {
    const { panel: schema } = MESSAGES["panel.draft-from-findings"].requests;
    const choose = (claimIds: string[]) =>
      schema.safeParse({
        v: 1,
        type: "panel.draft-from-findings",
        ...TAB,
        researchId: "r",
        claimIds,
        includeLinks: true,
      }).success;

    expect(choose(["a", "b", "c", "d", "e"])).toBe(true);
    expect(choose([])).toBe(false);
    expect(choose(["a", "a"])).toBe(false);
    expect(choose(["a", "b", "c", "d", "e", "f"])).toBe(false);
  });
});

describe("errors", () => {
  it("has the codes E1 to E14 and the reasons of RS-16", () => {
    expect(ERROR_CODES).toEqual(Array.from({ length: 14 }, (_, index) => `E${String(index + 1)}`));
    expect([...POLICY_REASONS].sort()).toEqual([
      "busy",
      "consent_missing",
      "destination_changed",
      "invalid_request",
      "messaging_page",
      "mode_off",
      "notice_needed",
      "only_links",
      "rate_limited",
    ]);
  });

  it.each([
    { code: "E99", reason: "timeout" },
    { code: "policy", reason: "anything" },
    { code: "E6", reason: "The provider said: your text is bad" },
    { code: "E6", reason: "http_500", provider: "someone" },
    { code: "E6", reason: "http_500", detail: "raw text" },
  ])("rejects %j", (error) => {
    expect(appError.safeParse(error).success).toBe(false);
  });
});

it("checking a message never tries to run text as code, which Luddy's CSP would report", () => {
  expect(z.config().jitless).toBe(true);
});

it("text from outside holds only signs that somebody can see (L1 of the review)", () => {
  const hidden = "\u{e0041}\u202e";
  const message = {
    ...{ v: 1, type: "page.open-panel", tab: "draft" },
    source: {
      ...source,
      text: `Seen.${hidden}`,
      comments: [{ role: "Commenter 1", text: `${hidden}Seen too.` }],
    },
  };
  const schema = MESSAGES["page.open-panel"].requests.page;
  expect(schema.parse(message).source).toMatchObject({
    text: "Seen.",
    comments: [{ text: "Seen too." }],
  });
  const nothing = { ...source, target: { role: null, text: hidden } };
  expect(schema.safeParse({ ...message, source: nothing }).success).toBe(false);
});
