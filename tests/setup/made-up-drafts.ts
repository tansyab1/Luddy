/** Drafts and answers of a model, made by chance, to try what happens to the addresses in them. */

const SITE = "https://example.com";
const PAGE = "https://example.com/a";
const PLANET = "https://en.wikipedia.org/wiki/Mercury_(planet)";
const ADDRESSES = [
  ...[SITE, `${SITE}/`, PAGE, PLANET, "www.example.org", "news.example.net/a?b=1&c=d#e"],
  ...["mail@example.org", "https://he.wikipedia.org/wiki/שלום", `${PAGE}/$&$1`],
];
const WORDS = ["We", "left", "early", "(so)", "“yes”", "[your example]", "[link 2]", "这样", "50%"];
const BEFORE = ["", "", "", "(", '"', "“"];
const AFTER = ["", "", ".", ",", ")", ").", "?", "”", ":"];
/** For a test with many rounds. It asks for right results; how long a text takes has its own tests. */
export const MANY_ROUNDS = { timeout: 20_000 };
/** Here `findAddresses` stops, and the URL parser of a browser may read on. */
export const SIGNS = [..."()'\"[]<>’”（、"];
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
    ...SIGNS.flatMap((sign) => [`${sign}@1249763844`, `${sign}:x@1249763844`]),
  ],
];

/** Always the same numbers for the same seed (mulberry32). */
export function randomFrom(seed: number) {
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

export function madeUpDraft({ below, one }: Random) {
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
export const madeUpAnswer = (words: string, { below, one }: Random) =>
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
export function linksIn(text: string): readonly string[] {
  const isOpen = (word: string) => word.split(")").length > word.split("(").length;
  return text.split(/\s+/).flatMap((word) => {
    let link = word.replace(/^[("“[]+/, "");
    while (/[.,:;!?"”’>\]]$/.test(link) || (link.endsWith(")") && isOpen(link))) {
      link = link.slice(0, -1);
    }
    return /:\/\/|\w\.[a-z]/i.test(link) ? [link] : [];
  });
}
export const sorted = (links: readonly string[]) => links.toSorted();

/**
 * What the URL parser of a browser makes of each word, from every place on where a scheme can begin.
 * It is the judge of the cleaning: no list of signs stands between it and the text.
 */
export function linksWithHost(text: string): readonly string[] {
  return text.split(/\s+/).flatMap((word) =>
    Array.from(word.matchAll(/(?=([a-z][a-z\d+.\-]*:.*))/giu), ([, link = ""]) => link).filter(
      (link) => {
        try {
          return new URL(link).host !== "";
        } catch {
          return false;
        }
      },
    ),
  );
}

const SCHEMES = ["https:", "http:", "HTTPS:", "ftp:", "ws:", "xhttps:", "made-up:", "a:"];
const SLASHES = ["//", "//", "//", "/", "", "///", "\\\\", "\\", "/\\"];
const SERVERS = ["1249763844", "0x4a7de204", "localhost", "[::1]", "evil.com", "74.125.226.4"];
const PATHS = ["", "/login", "/a@b", "?x=1", "#a", ":80/x", "."];

/** A link that a model has made up, with signs where a careless reader of links stops. */
export function madeUpLink({ below, one }: Random): string {
  /** Any sign that is written, from all of the first plane. */
  const anySign = () => {
    const sign = String.fromCodePoint(0x21 + below(0xd7ff - 0x21));
    return /[\s\p{C}/?#\\]/u.test(sign) ? "'" : sign;
  };
  const signs = Array.from({ length: below(5) }, () => (below(4) === 0 ? anySign() : one(SIGNS)));
  const user = one(["", "x", "example.com", "https", ":p", ""]);
  const glue = signs.length > 0 || user ? "@" : "";
  return one(SCHEMES) + one(SLASHES) + signs.join("") + user + glue + one(SERVERS) + one(PATHS);
}
