import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/shared/messaging/contracts";
import {
  buildRegistry,
  EXCERPT_MAX_CHARS,
  namesOf,
  type Page,
  readableDay,
  sourceOf,
} from "./evidence";

const page = (fields: Partial<Page> = {}): Page => ({
  url: "https://news.example/report",
  title: "A report",
  date: null,
  excerpt: "The fall was about 20 percent.",
  ...fields,
});
const urls = (...list: string[]) => buildRegistry(list.map((url) => page({ url })));

describe("the registry", () => {
  it("gives each page an ID and keeps title, address, date and excerpt", () => {
    expect(
      buildRegistry([page({ date: "2026-03-12T10:00:00Z" }), page({ url: "http://b.example/" })]),
    ).toEqual([
      {
        sourceId: "s1",
        title: "A report",
        url: "https://news.example/report",
        date: "2026-03-12",
        excerpt: "The fall was about 20 percent.",
      },
      {
        sourceId: "s2",
        title: "A report",
        url: "http://b.example/",
        date: null,
        excerpt: "The fall was about 20 percent.",
      },
    ]);
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "file:///etc/passwd",
    "ftp://a.example/",
    "oai-weather",
    "",
    "https://reuters.com@evil.example/",
    "https://:secret@evil.example/",
    `https://a.example/${"x".repeat(2_048)}`,
  ])("leaves out the address %s", (url) => {
    expect(urls(url, "https://good.example/")).toMatchObject([
      { sourceId: "s1", url: "https://good.example/" },
    ]);
  });

  it("holds at most five pages, and each address once", () => {
    const many = Array.from({ length: 9 }, (_, index) => `https://${index}.example/`);
    expect(urls("https://0.example", ...many).map(({ url }) => url)).toEqual(many.slice(0, 5));
  });

  it("takes pages with an excerpt first, because the others cannot settle a claim", () => {
    const registry = buildRegistry([
      page({ url: "https://empty.example/", excerpt: " \u200b " }),
      page({ url: "https://full.example/" }),
    ]);
    expect(registry.map(({ url, excerpt }) => [url, excerpt])).toEqual([
      ["https://full.example/", "The fall was about 20 percent."],
      ["https://empty.example/", ""],
    ]);
  });

  it("the later copy of a page can bring the excerpt", () => {
    expect(buildRegistry([page({ excerpt: "" }), page()])).toMatchObject([
      { excerpt: "The fall was about 20 percent." },
    ]);
  });

  it.each([null, "", " \u200b"])("uses the host if the title is %j", (title) => {
    expect(buildRegistry([page({ title })])).toMatchObject([{ title: "news.example" }]);
  });

  it("cuts a host that stands for the title, so that the result still fits the contract", () => {
    const host = `${"a".repeat(60)}.${"b".repeat(60)}.${"c".repeat(60)}.${"d".repeat(40)}.example`;
    const [source] = buildRegistry([page({ url: `https://${host}/x`, title: null })]);

    expect(source?.title).toBe(host.slice(0, 200));
    expect(source?.url).toContain(host);
  });

  it("cuts and cleans long texts of a page", () => {
    const [source] = buildRegistry([
      page({ title: `a\n\u202eb${"t".repeat(900_000)}`, excerpt: "e".repeat(900_000) }),
    ]);
    expect(source?.title).toBe(`a b${"t".repeat(197)}`);
    expect(source?.excerpt).toHaveLength(EXCERPT_MAX_CHARS);
  });

  it("gives sources that fit the contract, without the excerpt", () => {
    const [found] = buildRegistry([page({ date: "April 30, 2025" })]);
    const source = sourceOf(found!);
    expect(source).not.toHaveProperty("excerpt");
    const claim = {
      claimId: "c",
      text: "t",
      status: "supported",
      reason: "r",
      summarisedBy: null,
      sources: [source],
    };
    const research = {
      mode: "search",
      researchId: "r",
      summary: "s",
      opinions: [],
      inputShortened: false,
      usage: { aiRequests: 1, searches: null },
      claims: [claim],
    };
    const workspace = MESSAGES["workspace.get"].response.shape.workspace.unwrap().shape.research;
    expect(workspace.safeParse(research).error).toBeUndefined();
  });
});

it("the names of the sources are their hosts, with and without www", () => {
  expect(namesOf(urls("https://www.news.example/a", "https://b.example:8443/"))).toEqual([
    "www.news.example",
    "news.example",
    "b.example:8443",
    "b.example:8443",
  ]);
});

describe("the date of a page", () => {
  it.each([
    ["2026-03-12", "2026-03-12"],
    ["2026-03-12T23:59:00-08:00", "2026-03-12"],
    ["April 30, 2025", "2025-04-30"],
    ["Apr 3, 2025", "2025-04-03"],
    ["Tue, 11 Mar 2025 17:00:00 GMT", "2025-03-11"],
    ["2026-02-30", null],
    ["Foo 3, 2025", null],
    ["2 days ago", null],
    ["0000-00-00", null],
    ["", null],
    [null, null],
  ])("%j is %j", (text, expected) => {
    expect(readableDay(text)).toBe(expected);
  });
});
