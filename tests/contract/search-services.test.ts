/**
 * The search services against the shared checks (AC-030e). A service is an adapter and a description:
 * the second one here is made up in this file, and needs nothing else.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createProviderCall } from "@/features/providers/infrastructure/provider-call";
import {
  SEARCH_SERVICES,
  type SearchService,
} from "@/features/research/infrastructure/search-services";
import { SEARCH_QUERY_MAX_CHARS } from "@/shared/config/limits";
import { createGuardedFetch, type Transport } from "@/shared/net/guarded-fetch";
import { type MockProvider, startMockProvider } from "../mock-provider/server";
import { describeSearch, failureOf, QUERY } from "./search-suite";

const [tavily] = SEARCH_SERVICES as [SearchService];
const KEY = "made-up-words-for-a-test-wxyz";

/** It has another address, other words and its own way to send a query. */
const second: SearchService = {
  // The list of known names is part of the message contract, and this name is not in it.
  id: "tavily",
  label: "Made-up Search",
  origin: "https://search.example",
  pricingUrl: "https://search.example/prices",
  dataNotice: "Made-up Search forgets every query.",
  create: (deps) => {
    const call = createProviderCall("tavily", deps);
    const headers = (key: string) => ({ authorization: key });
    return {
      search: ({ query }, context) =>
        call(
          {
            ...{ url: "https://search.example/find", method: "POST", headers },
            body: { find: query },
            read: async (response) => {
              const { hits } = JSON.parse(await response.text()) as {
                hits: { link: string; name: string; words: string }[];
              };
              const pages = hits.map(({ link, name, words }) => ({
                ...{ url: link, title: name, excerpt: words },
                date: null,
              }));
              return { pages, searches: 1, summarisedBy: null };
            },
          },
          context,
        ),
      test: (context) =>
        call(
          {
            ...{ url: "https://search.example/key", method: "GET", headers },
            read: async (response) => void (await response.text()),
          },
          context,
        ),
    };
  },
};

function describeService(service: SearchService, usagePath: string): void {
  let mock: MockProvider;
  beforeAll(async () => {
    mock = await startMockProvider();
  });
  afterAll(() => mock.stop());
  const keyTest = () => {
    const transport: Transport = (url, init) =>
      fetch(url.replace(service.origin, mock.httpOrigin), init);
    return service
      .create({
        fetch: createGuardedFetch(transport),
        hasAccess: () => Promise.resolve(true),
        isOnline: () => true,
      })
      .test({ signal: new AbortController().signal, withKey: (_origin, work) => work(KEY) });
  };

  describe(`${service.label}: its description`, () => {
    it("says where queries go, what it costs, and what happens to them", () => {
      expect(service.origin).toBe(new URL(service.origin).origin);
      expect(service.pricingUrl).toMatch(/^https:/);
      expect(service.dataNotice).toContain(service.label);
    });
  });

  describe(`${service.label}: the test of the key`, () => {
    it("asks for the account and makes no search", async () => {
      mock.clear();
      mock.use({ kind: "success" });
      await keyTest();

      expect(mock.requests().map(({ method, path }) => `${method} ${path}`)).toEqual([usagePath]);
      expect(mock.requests()[0]?.body).toBeNull();
    });

    it("a wrong key is E1", async () => {
      mock.use({ kind: "error", code: "E1" });

      expect((await failureOf(keyTest())).code).toBe("E1");
    });
  });
}

const ERRORS = ["E1", "E3", "E6", "E7"] as const;

describeSearch({
  service: "tavily",
  create: tavily.create,
  origin: "https://api.tavily.com",
  errors: ERRORS,
  hasDates: true,
  checkBody: (body) =>
    expect(body).toEqual({
      query: QUERY.query,
      search_depth: "basic",
      max_results: 5,
      include_answer: false,
    }),
});
describeService(tavily, "GET /usage");

describe("a second service", () => {
  describeSearch({
    service: "tavily",
    create: second.create,
    origin: "https://search.example",
    errors: ["E1", "E6", "E7"],
    hasDates: false,
    checkBody: (body) => expect(body).toEqual({ find: QUERY.query }),
  });
  describeService(second, "GET /key");
});

describe("Tavily", () => {
  const sendWith = (response: () => Response, query = "a query") => {
    const transport = vi.fn<Transport>().mockImplementation(() => Promise.resolve(response()));
    const work = tavily
      .create({
        fetch: createGuardedFetch(transport),
        hasAccess: () => Promise.resolve(true),
        isOnline: () => true,
      })
      .search(
        { claim: "The claim itself.", query },
        { signal: new AbortController().signal, withKey: (_origin, run) => run(KEY) },
      );
    return { work, transport };
  };

  it.each([
    [400, "E9"],
    [401, "E1"],
    [429, "E7"],
    [432, "E3"],
    [433, "E3"],
    [500, "E6"],
  ])("status %i is %s", async (status, code) => {
    const body = JSON.stringify({ detail: { error: "A made-up error text." } });
    const { work } = sendWith(() => new Response(body, { status }));

    expect(await failureOf(work)).toMatchObject({ code, provider: "tavily" });
  });

  it("gets at most 200 characters, and never the claim beside the query", async () => {
    const { work, transport } = sendWith(() => new Response('{"results":[]}'), "word ".repeat(100));
    await work;
    const sent = transport.mock.lastCall?.[1].body as string;

    expect((JSON.parse(sent) as { query: string }).query.length).toBeLessThanOrEqual(
      SEARCH_QUERY_MAX_CHARS,
    );
    expect(sent).not.toContain("The claim itself.");
  });

  it.each(["no JSON", "[]", '{"results":[{"title":"No address"}]}'])(
    "the answer %s is E9",
    async (text) => {
      expect((await failureOf(sendWith(() => new Response(text)).work)).code).toBe("E9");
    },
  );
});

it("this build, which is for development, has Tavily in the list", () => {
  expect(SEARCH_SERVICES.map(({ id }) => id)).toEqual(["tavily"]);
});
