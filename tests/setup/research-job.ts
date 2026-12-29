/** Everything around a research job is made up here, except the storage. */
import { vi } from "vitest";
import type { GenerateRequest, ModelProvider } from "@/features/providers/domain/provider";
import { searchedBy } from "@/features/providers/domain/destination";
import type { ClaimQuery, Evidence } from "@/features/research/domain/evidence";
import type { PostContext, SearchingService, Workspace } from "@/shared/messaging/contracts";
import type { JobContext, JobDestination } from "@/shared/messaging/jobs";
import { createSessionStore, type SessionStore } from "@/shared/storage/session-store";
import { createFakeSessionArea } from "./session-area";

export const TAB = 7;
export const post: PostContext = {
  origin: "pasted",
  text: "Small teams release twice as often. I like small teams.",
  target: null,
  comments: [],
  isShortened: false,
  hasMedia: false,
};
export const analysisOf = (count: number) => ({
  summary: "The post compares teams.",
  opinions: ["I like small teams."],
  claims: Array.from({ length: count }, (_, index) => ({
    text: `Claim ${index + 1}.`,
    query: `query ${index + 1}`,
  })),
});
export const confirmed: JobDestination = {
  destinationId: "shown",
  providerType: "openai",
  model: "model-a",
  // Not the address of any provider, so that no constant can take its place.
  baseUrl: "https://confirmed.invalid/v1",
  isLoopback: false,
  hasKey: true,
  modelFact: "unknown",
  jsonMode: "schema",
  searchSource: "native",
};
export const base = { v: 1, requestId: "request-1", destinationId: "shown", tabId: TAB } as const;

export const generate = vi.fn<ModelProvider["generate"]>();
export const send = vi.fn();
export const store = vi.fn();
export const report = vi.fn();
export const lend = vi.fn();
export const contextTokensOf = vi.fn<(place: object) => Promise<number | null>>();
type Search = (query: ClaimQuery, context: Readonly<{ signal: AbortSignal }>) => Promise<Evidence>;
export const search = vi.fn<Search>();
export const serviceSearch = vi.fn<Search>();
export const lendServiceKey = vi.fn();
export const readNoticeAcceptedFor = vi.fn<() => Promise<SearchingService | null>>();
const adapter: ModelProvider = {
  capabilities: { nativeSearch: true, jsonMode: "schema" },
  generate,
  test: vi.fn(),
};

export const setup = { session: createSessionStore(createFakeSessionArea().area) };
/** What the job runner gives to a job. */
export let job = { controller: new AbortController(), to: confirmed };
export const context = (): JobContext => ({ signal: job.controller.signal, report, send, store });

/** Call it in `beforeEach`. */
export function prepareResearchJob() {
  vi.resetAllMocks();
  job = { controller: new AbortController(), to: confirmed };
  setup.session = createSessionStore(createFakeSessionArea().area);
  lend.mockReturnValue("the key lender");
  contextTokensOf.mockResolvedValue(null);
  send.mockImplementation(
    async (request: (signal: AbortSignal, to: JobDestination) => Promise<unknown>) => {
      const { signal } = job.controller;
      signal.throwIfAborted();
      return request(signal, job.to);
    },
  );
  readNoticeAcceptedFor.mockImplementation(() => {
    const { searchSource, providerType } = job.to;
    return Promise.resolve(searchedBy(searchSource, providerType));
  });
  search.mockImplementation(({ claim }) => Promise.resolve(evidenceFor(claim)));
  serviceSearch.mockImplementation(({ query }) => Promise.resolve(evidenceFor(query)));
  lendServiceKey.mockReturnValue("the lender of the service's key");
  store.mockImplementation((write: () => unknown) => write());
}

export const access = (session: SessionStore = setup.session) => ({
  providers: new Map([[confirmed.providerType ?? "openai", adapter]] as const),
  withKeyOf: lend,
  contextTokensOf,
  session,
  native: new Map([["openai", { search }]] as const),
  services: new Map([["tavily", { search: serviceSearch }]] as const),
  withServiceKeyOf: lendServiceKey,
  readNoticeAcceptedFor,
});

/** One page that says something about it. */
export const evidenceFor = (text: string): Evidence => ({
  pages: [
    {
      url: `https://news.example/${encodeURIComponent(text)}`,
      title: `About ${text}`,
      date: "2025-04-30",
      excerpt: `Words about ${text}`,
    },
  ],
  searches: 2,
  summarisedBy: null,
});
const isAnalysis = ({ answer: { name } }: GenerateRequest) => name === "analysis";
/** The model finds this many claims, and supports each one. */
export const answerAll = (claimCount: number) =>
  generate.mockImplementation((request) =>
    Promise.resolve(
      answer(
        isAnalysis(request)
          ? analysisOf(claimCount)
          : { status: "supported", reason: "The page says so.", source_ids: ["s1"] },
      ),
    ),
  );

export const answer = (content: unknown) =>
  ({ text: JSON.stringify(content), stopReason: "complete" }) as const;
export const sentRequest = (index = 0): GenerateRequest => {
  const [request] = generate.mock.calls[index] ?? [];
  if (!request) throw new Error("nothing was sent");
  return request;
};
export const storedWorkspace = async (): Promise<Workspace | null> => {
  const stored = await setup.session.readWorkspace(TAB);
  return stored.status === "ok" ? stored.value : null;
};
export const draftsWith = (editedText: string | null): NonNullable<Workspace["draftSet"]> => ({
  setId: "set-1",
  isUsed: false,
  drafts: (["insight", "question", "counterpoint"] as const).map((angle) => ({
    draftId: angle,
    angle,
    text: "A draft.",
    editedText,
  })),
});
