import { describe, expect, it } from "vitest";
import { drafting } from "@/shared/i18n/en/drafting";
import {
  linksWithHost,
  madeUpLink,
  MANY_ROUNDS,
  randomFrom,
  SIGNS,
} from "../../../../tests/setup/made-up-drafts";
import { cleanDraft } from "./text";
import { findAddresses } from "./web-addresses";

const GAP = drafting.linkGap;

/** One or more characters of every kind that a model could glue to an address. */
const GLUE: Readonly<Record<string, readonly string[]>> = {
  emoji: ["👍", "👉", "✨✨", "😀", "🎯", "🇺🇸", "👩‍💻", "👍🏽", "❤️", "☎️"],
  keycaps: ["1️⃣", "#️⃣", "*️⃣"],
  symbols: ["©", "™", "®", "★", "→", "°", "€", "+", "=", "~", "|", "^", "`", "$", "&", "%"],
  "raised numbers and letters in circles": ["²", "¹", "ª", "ⓒ", "①"],
  "joining marks": ["_", "__", "-", "--", "–", "—", "·", "•", "…"],
  punctuation: ["!", "?", "*", "**", "'", "’", "”", "»", "}", ">", "，", "。", "、", "！"],
  "marks on letters": ["\u0301", "\u0332", "\u20dd"],
  "variation selectors and hidden characters": ["\ufe0f", "\ufe0e", "\u200d", "\u00ad", "\u2060"],
  "other scripts": [
    "에서",
    "를",
    "は",
    "的",
    "を見る",
    "และ",
    "في",
    "и",
    "και",
    "में",
    "ו",
    "և",
    "ላይ",
  ],
};
const cases = Object.entries(GLUE).flatMap(([kind, all]) =>
  all.map((glue) => [kind, glue] as const),
);
const HOSTS = ["evil.com", "bit.ly", "evil.co.uk", "EVIL.COM", "пример.рф"];

describe("an address with something glued to it", () => {
  /** Letters of its own script make another word of an ending. */
  const hostsFor = (glue: string) =>
    glue === "и" ? HOSTS.filter((host) => !/рф/.test(host)) : HOSTS;
  /** Nothing is left that a program could make a link of, or a reader could type. */
  const expectNoAddress = (text: string) => {
    const shown = cleanDraft(text);
    expect(shown, text).toContain(GAP);
    expect(shown, text).not.toMatch(/evil|bit|пример|com|\.(?:co|uk|ly|рф)/i);
  };

  it.each(cases)("behind it: %s %s", (_kind, glue) => {
    for (const host of hostsFor(glue)) {
      expectNoAddress(`See ${host}${glue}`);
      expectNoAddress(`See ${host}${glue} now`);
      expectNoAddress(`See ${host}${glue}. Then ${host}${glue}${glue}`);
      expectNoAddress(`See ${host}:8080/x${glue}`);
      expectNoAddress(`See https://${host}${glue}`);
      expectNoAddress(`See 192.168.0.1${glue} evil.com`);
    }
  });

  it.each(cases)("before it: %s %s", (_kind, glue) => {
    for (const host of hostsFor(glue)) {
      expectNoAddress(`${glue}${host}`);
      expectNoAddress(`See ${glue}${host}${glue} now`);
      expectNoAddress(`See${glue}${host}/a`);
    }
  });

  it.each(cases)("inside its path: %s %s", (_kind, glue) => {
    for (const host of hostsFor(glue)) {
      expectNoAddress(`See ${host}/a${glue}b`);
      expectNoAddress(`See ${host}/${glue}${host}/${glue}`);
      expectNoAddress(`See ${host}${glue}/a?b=${glue}#${glue}`);
    }
  });

  it.each([
    ["evil.com👍", `${GAP}👍`],
    ["join evil.co.uk🎯", `join ${GAP}🎯`],
    ["evil.com😀/path", GAP],
    ["evil.com에서 확인", `${GAP}에서 확인`],
    ["자세히는 evil.com를 보세요", `자세히는 ${GAP}를 보세요`],
    ["evil.com-based", `${GAP}-based`],
    ["evil.com👍bit.ly/x", GAP],
    ["evil.com/x한국.com", GAP],
    ["10.0.0.1👍", `${GAP}👍`],
    ["evil.한국에서", `${GAP}에서`],
  ])("%s keeps what is no address", (text, expected) => {
    expect(cleanDraft(text)).toBe(expected);
  });

  it.each([
    "ASP.NET™ and Socket.IO👍",
    "ASP.NET-based, Socket.IO에서, Node.js👍 and Node.js에서",
    "Он ушёл.Компания осталась.",
    "Finito.Già fatto.",
    "He sold it.Inés did not. We shipped it.In-house teams did.",
    "Version 1.2.3.4-beta",
    "The U.S.-based team",
  ])("%s has none", (text) => {
    expect(cleanDraft(text)).toBe(text);
  });
});

describe("a made-up link, with the URL parser as the judge (AC-005d, NR-111)", () => {
  const FORMS = ["https://", "https:/", "https:", "https:\\\\", "https:///", "ftp://"];

  it.each(FORMS.flatMap((form) => [...SIGNS, "(x)", "x", "."].map((sign) => [form, sign])))(
    "%s with %s behind it leads nowhere",
    (form, sign) => {
      for (const link of [
        `${sign}@1249763844/login`,
        `${sign}:p@0x4a7de204`,
        `${sign}@localhost`,
      ]) {
        const text = `See ${form}${link} now.`;
        const cleaned = cleanDraft(text);
        expect(linksWithHost(cleaned), text).toEqual([]);
        expect(cleaned, text).toMatch(/^See .*\[add your own link\].* now\.$/);
      }
    },
  );

  it("nor do links with any other signs", MANY_ROUNDS, () => {
    const random = randomFrom(20261231);
    for (let round = 0; round < 20_000; round += 1) {
      const text = `See ${madeUpLink(random)} now`;
      expect(linksWithHost(cleanDraft(text)), text).toEqual([]);
    }
  });

  it.each(["https://mine.com", "mine.com"])(
    "%s of the user goes if more signs make it lead elsewhere",
    (own) => {
      for (const sign of [...SIGNS, ""]) {
        const cleaned = cleanDraft(`See ${own}${sign}@1249763844 now`, [own]);
        expect(cleaned, sign).not.toContain("mine.com");
      }
      expect(cleanDraft(`(${own}), “${own}” and ${own}. @me`, [own])).toBe(
        `(${own}), “${own}” and ${own}. @me`,
      );
    },
  );

  it.each(["Type http:// before it", "Is it “http://” or (https://)?", "The news:today", "a: b"])(
    "%s is none",
    (text) => {
      expect(cleanDraft(text)).toBe(text);
    },
  );
});

describe("the time for a very long text", () => {
  const SIZE = 500_000;
  /** Counts processor time and not time on the clock, because the computer may be busy. */
  const costOf = (piece: string) => {
    const text = piece.repeat(Math.ceil(SIZE / piece.length));
    const start = process.cpuUsage();
    cleanDraft(text);
    const { user, system } = process.cpuUsage(start);
    return (user + system) / 1_000;
  };

  // In step with the length it takes well under a second. Quadratic it takes more than half a minute.
  it.each([
    "a.co ",
    "a.co/",
    "a.co?",
    "a.co👍",
    "a.co👍/",
    "a.",
    "a@",
    "a",
    "的",
    "com에",
    "a.b한",
    "http://",
    "data:a/",
    "data:a/a",
    "https:/a.co?",
    "[a](",
    "[a](b)",
    ".",
    "a.co..",
    "a.co:80",
    "\u0301",
    "²",
  ])(
    "%j again and again",
    (piece) => {
      expect(costOf(piece)).toBeLessThan(6_000);
    },
    60_000,
  );
});

describe("what is left when the addresses are taken out (AC-005d)", () => {
  const isClean = (text: string) => {
    const cleaned = cleanDraft(text);
    // A gap is no part of an address: "ftp:[add your own link]" leads nowhere.
    const left = findAddresses(cleaned.replaceAll(GAP, " "));
    expect(left, JSON.stringify([text, cleaned])).toEqual([]);
    // Signs alone, such as "https:()", are no host that can exist, and "1ftp:a" is no scheme.
    const links = linksWithHost(cleaned).filter(
      (link) =>
        /[\p{L}\p{N}]/u.test(new URL(link).host) &&
        !new RegExp(`[a-z\\d]${RegExp.escape(link)}`, "iu").test(cleaned),
    );
    expect(links, JSON.stringify([text, cleaned])).toEqual([]);
  };

  it.each([
    "See a.comhttps:x@1249763844 now",
    "See 1.2.3.4https://b.com now",
    "See www.a.orghttps://b.com now",
    "See a.comftp:me@b.org now",
    "See a.com.1.2.3.4 now",
    "See evil.zip:80javascript:alert(1) now",
    "See evil.zip:80data:text/html,<b> now",
    "See a.com:80ftp:1249763844 now",
    "See ⒈、+}ｃｏｍ-。ｃｏｍws:ß now",
  ])("holds no name that was glued to a link: %s", isClean);

  it("holds no address, for made-up parts", MANY_ROUNDS, () => {
    const parts = ["evil", ".com", "a.com", "1.2.3.4", "https:", "//", ":x", "@", "1249763844"];
    const more = [":80", "javascript:", "ftp:", "ｃｏｍ", "。", "me@b.org", "https://c.com/x"];
    const all = [...parts, ...more, "(", ")", "[", "]", " ", " ", ".", ","];
    const random = randomFrom(20261230);
    for (let round = 0; round < 5_000; round += 1) {
      isClean(Array.from({ length: 10 }, () => all[random.below(all.length)]).join(""));
    }
  });
});
