import { describe, expect, it } from "vitest";
import {
  linksIn,
  madeUpAnswer,
  madeUpDraft,
  MANY_ROUNDS,
  randomFrom,
  sorted,
} from "../../../../tests/setup/made-up-drafts";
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
  const withoutSpaces = (text: string) => text.replace(/\s+/g, "");

  it(
    "no address is sent, none is lost, changed or new, and the user's words stay",
    MANY_ROUNDS,
    () => {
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
    },
  );
});

describe("the user's own address with others glued to it", () => {
  const signsOf = (text: string) => Array.from(text.replace(/\s+/g, "")).toSorted().join("");
  /** In odd texts an address may move below the draft, but no letter is lost and no gap appears. */
  const isKept = (draft: string) => {
    expect(signsOf(changed(draft, same)), draft).toBe(signsOf(draft));
  };

  it.each([
    "Read https://x.io/(a)mine.com:80详情.中国 now",
    "Read https://a.com)b.com:80点.com now",
    "Docs: https://x.io/(v2)api.x.io:443文档.公司 ok",
    "Read a.com)www.example.orgé.com now",
    "Read a.com:80javascript:alert(1) now",
  ])("stays whole and in its place if the model changes nothing: %s", (draft) => {
    expect(changed(draft, same)).toBe(draft);
  });

  it("stays whole, for made-up parts", MANY_ROUNDS, () => {
    const parts = [
      "a.com",
      "www.b.org",
      "https://c.com/x",
      "/(a)",
      ")",
      "(",
      ":80",
      "详情",
      ".中国",
    ];
    const all = [...parts, "é", ".com", "javascript:", "ftp:", "1.2.3.4", "@", " ", " ", ",", "me"];
    const random = randomFrom(20261231);
    for (let round = 0; round < 5_000; round += 1) {
      isKept(`We ${Array.from({ length: 8 }, () => all[random.below(all.length)]).join("")} ok`);
    }
  });
});
