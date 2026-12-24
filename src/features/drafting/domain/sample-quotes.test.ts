import { describe, expect, it } from "vitest";
import { quotesSample } from "./sample-quotes";

const SAMPLE =
  "Last spring we moved three teams to a four-day week, and the first month was honestly a mess. By June nobody wanted to go back.";
const LONG_RUN = "moved three teams to a four-day week, and the first month was honestly a mess";
const JAPANESE =
  "\u5148\u6708\u304b\u3089\u79c1\u305f\u3061\u306f\u4e09\u3064\u306e\u30c1\u30fc\u30e0\u3067\u9031\u4f11\u4e09\u65e5\u5236\u3092\u59cb\u3081\u307e\u3057\u305f\u304c\u6700\u521d\u306e\u4e00\u304b\u6708\u306f\u6b63\u76f4\u306b\u8a00\u3063\u3066\u6df7\u4e71\u3057\u3066\u3044\u307e\u3057\u305f";
const quotes = (draft: string, samples: readonly string[] = [SAMPLE], known: string[] = []) =>
  quotesSample([draft], samples, known);

describe("a draft that repeats a writing sample", () => {
  it.each([
    ["the whole sample", SAMPLE],
    ["a long run of it", `The writer says: ${LONG_RUN}!`],
    ["other capitals", LONG_RUN.toUpperCase()],
    ["other spaces and lines", LONG_RUN.replaceAll(" ", "\n  ")],
    ["dots between the letters", [...LONG_RUN].join(".")],
    ["signs that nobody sees", [...LONG_RUN].join("\u200b")],
    [
      "wide letters",
      LONG_RUN.replace(/[a-z]/g, (one) => String.fromCharCode(one.charCodeAt(0) + 0xfee0)),
    ],
  ])("%s", (_name, draft) => expect(quotes(draft)).toBe(true));

  it.each([
    ["forms of Han characters", "\u{e0101}"],
    ["forms of emoji", "\ufe0f"],
    ["fillers that count as letters", "\u3164"],
    ["joiners", "\u200d"],
  ])("with %s between the signs", (_name, sign) => {
    expect(quotes([...JAPANESE].join(sign), [JAPANESE])).toBe(true);
    expect(quotes(JAPANESE, [[...JAPANESE].join(sign)])).toBe(true);
  });

  it("in a script without spaces", () => {
    expect(quotes(`\u306f\u3044\u3002${JAPANESE.slice(4, 40)}`, [JAPANESE])).toBe(true);
    expect(quotes(JAPANESE.slice(4, 14), [JAPANESE])).toBe(false);
  });

  it("in any of the samples and any of the drafts", () => {
    expect(quotesSample(["A thought.", LONG_RUN], ["Another text of mine.", SAMPLE], [])).toBe(
      true,
    );
  });

  it("a short sample as a whole, but not a very short one", () => {
    const short = "My bees and I had a quiet spring this year.";
    expect(quotes(`They wrote: ${short}`, [short])).toBe(true);
    expect(quotes("Congrats on the launch! Well done.", ["Congrats on the launch!"])).toBe(false);
  });
});

describe("no false alarm", () => {
  it.each([
    [
      "the voice without the words",
      "We tried a shorter week too. June was when it finally clicked for us.",
    ],
    ["a common phrase", "Thanks for sharing this. By June nobody wanted to go back."],
    ["a part below the limit", "The first month was honestly a mess for us as well."],
  ])("%s", (_name, draft) => expect(quotes(draft)).toBe(false));

  it("words that the post or the user's own draft has too", () => {
    expect(quotes(`You say: ${LONG_RUN}.`, [SAMPLE], [`Our post: ${SAMPLE}`])).toBe(false);
  });

  it("no samples, or empty ones", () => {
    expect(quotes(SAMPLE, [])).toBe(false);
    expect(quotes(SAMPLE, ["", "  ...  "])).toBe(false);
  });
});

it("stays fast with the longest samples and answers", () => {
  const sample = (seed: number) =>
    Array.from({ length: 2_000 }, (_, at) =>
      String.fromCharCode(97 + ((at * at + seed) % 26)),
    ).join("");
  const drafts = ["b", "c", "d"].map((sign) => sign.repeat(12_000));
  const start = performance.now();
  expect(quotesSample(drafts, [sample(1), sample(5), sample(9)], [])).toBe(false);
  expect(performance.now() - start).toBeLessThan(1_000);
});
