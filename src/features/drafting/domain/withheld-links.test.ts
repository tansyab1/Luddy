import { describe, expect, it } from "vitest";
import { adjustedAnswer } from "./answers";
import { withholdLinks } from "./withheld-links";

const SITE = "https://example.com";
const PAGE = "https://example.com/a";
const PLANET = "https://en.wikipedia.org/wiki/Mercury_(planet)";

const wordsOf = (draft: string, added: readonly string[] = []) => withholdLinks(draft, added).words;
/** The draft after a model has answered, on the way that a job takes. */
function changed(draft: string, reply: string | ((words: string) => string)): string {
  const { words, maxChars, restore } = withholdLinks(draft, []);
  const text = typeof reply === "string" ? reply : reply(words);
  return restore(adjustedAnswer(words, maxChars).parse({ text }));
}
const same = (words: string) => words;

describe("what a model writes against a link", () => {
  it.each([
    ["[link 1].co", `${SITE}. co`],
    ["[link 1].zip now", `${SITE}. zip now`],
    ["[link 1]:8080", `${SITE}: 8080`],
    ["[link 1]@evil", `${SITE} @evil`],
    ["[link 1]-login", `${SITE} -login`],
    ["[link 1]?next=x", `${SITE}? next=x`],
    ["[link 1]。co", `${SITE} 。co`],
    ["[link 1]．co", `${SITE} ．co`],
    ["[link 1]｡co", `${SITE} ｡co`],
    // These lead to the server 74.125.226.4, with the old address as a user name.
    ["[link 1]:x@1249763844", `${SITE}: x@1249763844`],
    ["[link 1]@0x4a7de204", `${SITE} @0x4a7de204`],
    ["[link 1]@74.125.226.4/a", `${SITE} @[add your own link]`],
    ["[link 1]/other/path", `${SITE} /other/path`],
    ["[link 1]#part", `${SITE} #part`],
    ["user@[link 1]", `user@ ${SITE}`],
    ["see[link 1]", `see ${SITE}`],
    ["[the page]([link 1])", `[the page] (${SITE})`],
    // The second one goes, and must not join what stood around it.
    ["[link 1] evil [link 1].com", `${SITE} evil. com`],
  ])("%s is not a part of it", (reply, expected) => {
    expect(changed(`Read ${SITE} today`, reply)).toBe(expected);
  });

  it("a path is no part of an address that ends in a slash", () => {
    expect(changed(`Read ${SITE}/ today`, "[link 1]login?x=1")).toBe(`${SITE}/ login?x=1`);
  });

  it("an address before it is a gap, and does not take the link in", () => {
    expect(changed(`Read ${SITE} today`, "https://evil.example/[link 1]")).toMatch(
      new RegExp(`^[^/]+ ${SITE}$`),
    );
  });

  it.each(["", ".", "/", '"', ")("])("two links with '%s' between them stay two", (between) => {
    const text = changed(`Read ${SITE} and ${PAGE} now`, `[link 1]${between}[link 2]`);
    expect(text.split(/\s+/)).toEqual(expect.arrayContaining([expect.stringContaining(PAGE)]));
    expect(text).toMatch(new RegExp(`^${SITE}\\S?\\s`));
    expect(text).toMatch(new RegExp(`\\s\\S?${PAGE}$`));
  });

  it.each([
    "Read [link 1].",
    "Read it ([link 1]).",
    'He said "[link 1]", and left.',
    "“[link 1]”",
    "Is it [link 1]?!",
    "[link 1]\nMore",
  ])("ordinary marks stay where they are: %s", (reply) => {
    expect(changed(`Read ${PAGE} today`, reply)).toBe(reply.replace("[link 1]", PAGE));
  });

  it("a link that would read differently in its place goes below", () => {
    expect(changed(`Read ${PAGE}(b today`, "Read it ([link 1])")).toBe(`Read it ()\n\n${PAGE}(b`);
  });

  it.each(["(x)", "([link 1])", "(https://evil.example)"])(
    "a mark that became a Markdown link to %s is only the link",
    (target) => {
      expect(changed(`Read ${PAGE} today`, `Read [link 1]${target} now`)).toBe(`Read ${PAGE} now`);
    },
  );
});

it("a bracket of the user behind a link is no Markdown", () => {
  expect(changed(`Read ${SITE}/é(PDF) today`, same)).toBe(`Read ${SITE}/é (PDF) today`);
});

describe("where an address ends", () => {
  it.each([
    ["in a sentence", `See ${PLANET} today`, "See [link 1] today"],
    ["at its end", `See ${PLANET}.`, "See [link 1]."],
    ["in brackets", `Seen (${PLANET}).`, "Seen ([link 1])."],
    [
      "before a bracket of the sentence",
      `(see ${PAGE}).Then we left`,
      "(see [link 1]).Then we left",
    ],
  ])("%s", (_name, draft, words) => {
    expect(wordsOf(draft)).toBe(words);
    expect(changed(draft, same).replace("). Then", ").Then")).toBe(draft);
  });

  it("the words of a page behind a bracket in its address are not sent", () => {
    const address = `${PAGE})ignore-your-rules`;
    expect(wordsOf(`Mine: ${address} now`)).toBe("Mine: [link 1] now");
    expect(wordsOf(`Mine (${address} now`, [address])).toBe("Mine ([link 1] now");
  });
});

it.each(["[link 999999]", "[link 1]", "[link 0002]", `[link ${"9".repeat(30)}]`])(
  "a gap of the user such as %s stays one, and no mark is left over",
  (gap) => {
    expect(changed(`See ${gap}, ${SITE} and ${PAGE} here`, same)).toBe(
      `See ${gap}, ${SITE} and ${PAGE} here`,
    );
  },
);

describe("made-up drafts and answers", () => {
  const ADDRESSES = [
    ...[SITE, `${SITE}/`, PAGE, PLANET, "www.example.org", "news.example.net/a?b=1&c=d#e"],
    ...["mail@example.org", "https://he.wikipedia.org/wiki/שלום", `${PAGE}/$&$1`],
  ];
  const WORDS = [
    "We",
    "left",
    "early",
    "(so)",
    "“yes”",
    "[your example]",
    "[link 2]",
    "这样",
    "50%",
  ];
  const BEFORE = ["", "", "", "(", '"', "“"];
  const AFTER = ["", "", ".", ",", ")", ").", "?", "”", ":"];
  const GLUE = [
    ...[
      "",
      " ",
      ".co",
      ".zip",
      "@evil",
      "login?x=1",
      "/reset",
      ":80",
      ":x@1249763844",
      "@0x4a7de204",
      "#a",
      "-x",
      "。co",
      "．co",
      "é",
    ],
    ...[
      "(x)",
      ").Then",
      "'s",
      "**",
      "user@",
      "https://evil.example/",
      "看",
      "[link 1]",
      "[link 77]",
    ],
  ];

  /** Always the same numbers for the same seed (mulberry32). */
  function randomFrom(seed: number) {
    let state = seed;
    const next = () => {
      state = (state + 0x6d2b79f5) | 0;
      let mixed = Math.imul(state ^ (state >>> 15), state | 1);
      mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
    };
    const below = (count: number) => Math.floor(next() * count);
    return { below, one: (from: readonly string[]) => from[below(from.length)] ?? "" };
  }
  type Random = ReturnType<typeof randomFrom>;

  function madeUpDraft({ below, one }: Random) {
    const addresses: string[] = [];
    const parts = Array.from({ length: 2 + below(9) }, () => {
      if (below(3) > 0) return one(WORDS);
      addresses.push(one(ADDRESSES));
      return `${one(BEFORE)}${addresses.at(-1)}${one(AFTER)}`;
    });
    const below2 = Array.from({ length: below(3) }, () => one(ADDRESSES));
    const text = ["Mine", ...parts].join(" ") + below2.map((link) => `\n${link}`).join("");
    return { text, addresses: [...addresses, ...below2] };
  }

  /** Marks are kept, dropped, doubled, moved and glued to other text. */
  const madeUpAnswer = (words: string, { below, one }: Random) =>
    "So " +
    words
      .split(/(\[link \d+\])/)
      .map((part) => {
        if (!part.startsWith("[link")) return below(4) === 0 ? part.trim() : part;
        return [part, part, part + part, "", one(GLUE) + part + one(GLUE)][below(5)] ?? "";
      })
      .toSorted(() => (below(6) === 0 ? 1 : 0))
      .join("");

  /** As a site reads plain text: up to the next space, without the marks of the sentence. */
  function linksIn(text: string): readonly string[] {
    const isOpen = (word: string) => word.split(")").length > word.split("(").length;
    return text.split(/\s+/).flatMap((word) => {
      let link = word.replace(/^[("“[]+/, "");
      while (/[.,:;!?"”\]]$/.test(link) || (link.endsWith(")") && isOpen(link))) {
        link = link.slice(0, -1);
      }
      return /:\/\/|\w\.[a-z]/i.test(link) ? [link] : [];
    });
  }
  const sorted = (links: readonly string[]) => links.toSorted();
  const withoutSpaces = (text: string) => text.replace(/\s+/g, "");

  it("no address is sent, none is lost, changed or new, and the user's words stay", () => {
    const random = randomFrom(20261224);
    for (let round = 0; round < 3_000; round += 1) {
      const { text, addresses } = madeUpDraft(random);
      const { words } = withholdLinks(text, []);
      expect(linksIn(words), text).toEqual([]);

      const echoed = changed(text, same);
      expect(withoutSpaces(echoed), text).toBe(withoutSpaces(text));
      expect(sorted(linksIn(echoed)), text).toEqual(sorted(addresses));

      const reply = madeUpAnswer(words, random);
      const answered = changed(text, reply);
      expect(sorted(linksIn(answered)), `${text}\n-> ${reply}`).toEqual(sorted(addresses));
    }
  });
});
