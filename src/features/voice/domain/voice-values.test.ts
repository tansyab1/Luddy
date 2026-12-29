import { describe, expect, it } from "vitest";
import { voice as text } from "@/shared/i18n/en/voice";
import {
  DRAFT_LANGUAGES,
  VOICE_TONES,
  type VoiceProfile,
  voiceProfile,
} from "@/shared/messaging/contracts";
import {
  checkExpertise,
  checkPhrases,
  checkSample,
  EMPTY_VOICE,
  isEmptyVoice,
  profileOf,
  valuesOf,
  voiceSummary,
} from "./voice-values";

const full: VoiceProfile = {
  tone: "warm",
  expertise: "Supply chains.",
  language: "fr",
  avoidPhrases: ["game changer", "synergy"],
  samples: ["One.", "Two."],
};
const lines = (count: number, length = 5) =>
  Array.from({ length: count }, () => "a".repeat(length)).join("\n");

describe("the values of the form", () => {
  it.each([full, EMPTY_VOICE])("give the same profile back", (profile) => {
    expect(profileOf(valuesOf(profile))).toEqual(profile);
  });

  it("empty lines, empty samples and space around a text are not kept", () => {
    const values = {
      ...valuesOf(null),
      expertise: "  Trade. ",
      avoidPhrases: "\n one \r\n\n two\n  ",
      samples: [{ text: " " }, { text: " Mine.\n" }],
    };
    expect(profileOf(values)).toEqual({
      ...EMPTY_VOICE,
      expertise: "Trade.",
      avoidPhrases: ["one", "two"],
      samples: ["Mine."],
    });
  });

  it("a voice without anything in it is empty", () => {
    expect(isEmptyVoice(EMPTY_VOICE)).toBe(true);
    expect(isEmptyVoice({ ...EMPTY_VOICE, samples: ["  "] })).toBe(true);
    expect(isEmptyVoice({ ...EMPTY_VOICE, tone: "warm" })).toBe(false);
  });
});

describe("the limits (AC-022c), the same as in the contract", () => {
  const TOO_LONG = "This text is too long. Shorten it to 500 characters.";
  const isAccepted = (change: Partial<VoiceProfile>) =>
    voiceProfile.safeParse({ ...EMPTY_VOICE, ...change }).success;

  it.each([
    [500, true],
    [501, TOO_LONG],
  ])("expertise of %i characters", (length, result) => {
    expect(checkExpertise("a".repeat(length))).toBe(result);
    expect(isAccepted({ expertise: "a".repeat(length) })).toBe(result === true);
  });

  it.each([
    [2_000, true],
    [2_001, "This sample is too long. Shorten it to 2,000 characters."],
  ])("a sample of %i characters", (length, result) => {
    expect(checkSample("a".repeat(length))).toBe(result);
    expect(isAccepted({ samples: ["a".repeat(length)] })).toBe(result === true);
  });

  it.each([
    [lines(20, 80), true],
    [lines(21), "Use up to 20 phrases."],
    [`short\n\n${lines(1, 81)}`, "Phrase 2 is too long. Shorten it to 80 characters."],
  ])("phrases to avoid (%#)", (value, result) => {
    expect(checkPhrases(value)).toBe(result);
    const { avoidPhrases } = profileOf({ ...valuesOf(null), avoidPhrases: value });
    expect(isAccepted({ avoidPhrases })).toBe(result === true);
  });
});

describe("the choices", () => {
  it("name each tone and each language of the contract, in the order of RS-20", () => {
    expect(text.tones.map(([tone]) => tone)).toEqual(VOICE_TONES);
    expect(text.languages.map(([language]) => language)).toEqual(DRAFT_LANGUAGES);
    const names = text.languages.map(([, name]) => name);
    expect(names).toEqual([...names].sort((one, other) => one.localeCompare(other, "en")));
  });
});

describe("the line that says what is set", () => {
  it.each<[string | null, Partial<VoiceProfile>]>([
    [null, {}],
    ["Tone", { tone: "warm" }],
    ["Tone and language", { tone: "warm", language: "fr" }],
    ["Tone, language and 2 samples", { tone: "warm", language: "fr", samples: ["a", "b"] }],
    ["Tone, expertise, language, phrases to avoid and 2 samples", full],
    ["1 sample", { samples: ["a"] }],
  ])("%s", (line, change) => {
    expect(voiceSummary({ ...EMPTY_VOICE, ...change })).toBe(line);
  });
});
