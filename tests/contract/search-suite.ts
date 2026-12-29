/**
 * What every way to search must do: the search tool of a provider, and a search service (AC-030e).
 * It runs against the mock in the format of the service, with the real guarded fetch.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CallContext } from "@/features/providers/domain/provider";
import type { ProviderDeps } from "@/features/providers/infrastructure/provider-call";
import { type EvidenceSource, readableDay } from "@/features/research/domain/evidence";
import {
  AppFailure,
  appError,
  type ErrorCode,
  type ProviderType,
  type SearchServiceId,
} from "@/shared/messaging/errors";
import { createGuardedFetch, type Transport } from "@/shared/net/guarded-fetch";
import type { MockAnswer } from "../mock-provider/format";
import { type MockProvider, startMockProvider } from "../mock-provider/server";

const KEY = "made-up-words-for-a-test-wxyz";
export const QUERY = {
  claim: "Small teams release twice as often.",
  query: "small teams release frequency",
} as const;
export const FOUND: MockAnswer["sources"] = [
  {
    url: "https://news.example/a",
    title: "The first page",
    text: "A survey of 300 teams found the same.",
    date: "2025-04-30",
  },
  { url: "https://other.example/b?id=1", title: "The second page", text: "Others found less." },
];

type Subject = Readonly<{
  service: ProviderType | SearchServiceId;
  create: (deps: ProviderDeps) => EvidenceSource;
  /** Where it must send, and nowhere else. */
  origin: string;
  errors: readonly ErrorCode[];
  /** What the body is, and with that everything that is sent. */
  checkBody: (body: Record<string, unknown>) => void;
  /** Whether it gives the dates of pages. */
  hasDates: boolean;
}>;

const hasAccess = vi.fn<(origin: string) => Promise<boolean>>();
const isOnline = vi.fn<() => boolean>();
const keyFor = vi.fn<(origin: string) => string>();

/** One search on the mock, with everything that Luddy puts around it. */
export function createSearchBench({ create, origin }: Pick<Subject, "create" | "origin">) {
  let mock: MockProvider;
  const toMock: Transport = (url, init) => {
    expect(new URL(url).origin).toBe(origin);
    return fetch(url.replace(origin, mock.httpOrigin), init);
  };
  beforeAll(async () => {
    mock = await startMockProvider();
  });
  afterAll(() => mock.stop());
  beforeEach(() => {
    mock.clear();
    mock.use({ kind: "success", content: "What was found:", sources: FOUND });
    hasAccess.mockReset().mockResolvedValue(true);
    isOnline.mockReset().mockReturnValue(true);
    keyFor.mockReset().mockReturnValue(KEY);
  });
  const context = (signal: AbortSignal): CallContext => ({
    model: "made-up-model",
    baseUrl: origin,
    signal,
    withKey: (forOrigin, work) => work(keyFor(forOrigin)),
    modelFact: "unknown",
    jsonMode: "schema",
  });
  return {
    mock: () => mock,
    search: (signal = new AbortController().signal, transport = toMock) =>
      create({ fetch: createGuardedFetch(transport), hasAccess, isOnline }).search(
        QUERY,
        context(signal),
      ),
  };
}

export async function failureOf(work: Promise<unknown>) {
  const error: unknown = await work.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof AppFailure)) throw new Error("expected an AppFailure", { cause: error });
  expect(JSON.stringify([error, error.message])).not.toMatch(/made-up|made up/i);
  return appError.parse(error.error);
}

export function describeSearch(subject: Subject): void {
  const { service, origin, errors, checkBody, hasDates } = subject;
  const { mock, search } = createSearchBench(subject);
  const onlyRequest = () => {
    expect(mock().requests()).toHaveLength(1);
    return mock().requests()[0]!;
  };

  describe(`${service}: a search`, () => {
    it("gives the pages with address, title and words, after one request", async () => {
      const { pages, searches } = await search();

      expect(pages.map((page) => ({ ...page, date: readableDay(page.date) }))).toEqual(
        FOUND.map(({ url, title, text, date }) => ({
          url,
          title,
          date: hasDates ? (date ?? null) : null,
          excerpt: expect.stringContaining(text ?? "") as string,
        })),
      );
      expect(searches).toBe(1);
      const body = onlyRequest().body as Record<string, unknown>;
      expect(JSON.stringify(body)).not.toContain(KEY);
      checkBody(body);
    });

    it("that finds nothing is empty evidence, whatever a model writes", async () => {
      mock().use({ kind: "success", content: "See https://invented.example/x.", sources: [] });

      expect((await search()).pages).toEqual([]);
      onlyRequest();
    });

    it.each(["broken-stream", "too-large"] as const)(
      "with an answer that is %s is E9",
      async (kind) => {
        mock().use({ kind });

        expect(await failureOf(search())).toMatchObject({ code: "E9", provider: service });
        onlyRequest();
      },
    );
  });

  describe(`${service}: errors of a search`, () => {
    it.each(errors)("%s is recognised, without the service's text", async (code) => {
      mock().use({ kind: "error", code });

      expect(await failureOf(search())).toMatchObject({ code, provider: service });
      onlyRequest();
    });

    it.each([
      [true, "E6"],
      [false, "E5"],
    ])("no connection, with a network: %s, is %s", async (hasNetwork, code) => {
      isOnline.mockReturnValue(hasNetwork);
      const transport = vi.fn<Transport>().mockRejectedValue(new TypeError("made-up"));

      expect((await failureOf(search(undefined, transport))).code).toBe(code);
      expect(transport).toHaveBeenCalledOnce();
    });

    it("without access from Chrome it is E13, and nothing is sent", async () => {
      hasAccess.mockResolvedValue(false);

      expect((await failureOf(search())).code).toBe("E13");
      expect(keyFor).not.toHaveBeenCalled();
      expect(mock().requests()).toEqual([]);
    });
  });

  it(`${service}: the key is lent for the origin of the search`, async () => {
    await search();

    expect(keyFor).toHaveBeenCalledExactlyOnceWith(origin);
    expect(Object.values(onlyRequest().headers)).toContain("(hidden)");
  });

  it(`${service}: cancel closes the connection`, async () => {
    mock().use({ kind: "never" });
    const controller = new AbortController();
    const work = search(controller.signal);
    await vi.waitFor(() => expect(mock().requests()).toHaveLength(1));
    controller.abort();

    await expect(work).rejects.toMatchObject({ name: "NetworkFailure", reason: "aborted" });
    await vi.waitFor(() => expect(onlyRequest().end).toBe("closed-by-client"));
  });
}
