/**
 * What stands in the fields of the voice form, and the profile that is made of it. The limits are
 * those of the contract, which the worker checks again; a test compares both.
 */
import {
  AVOID_PHRASE_MAX_CHARS,
  AVOID_PHRASES_MAX_COUNT,
  EXPERTISE_MAX_CHARS,
  WRITING_SAMPLE_MAX_CHARS,
} from "@/shared/config/limits";
import { voice as text } from "@/shared/i18n/en/voice";
import type { VoiceProfile } from "@/shared/messaging/contracts";

type Tone = NonNullable<VoiceProfile["tone"]>;
type Language = NonNullable<VoiceProfile["language"]>;

export const NO_TONE = "none";
export const SAME_AS_POST = "post";

export type VoiceValues = {
  tone: Tone | typeof NO_TONE;
  expertise: string;
  language: Language | typeof SAME_AS_POST;
  /** One on each line. */
  avoidPhrases: string;
  samples: { text: string }[];
};

export const EMPTY_VOICE: VoiceProfile = {
  tone: null,
  expertise: "",
  language: null,
  avoidPhrases: [],
  samples: [],
};

export const valuesOf = (voice: VoiceProfile | null): VoiceValues => {
  const { tone, expertise, language, avoidPhrases, samples } = voice ?? EMPTY_VOICE;
  return {
    tone: tone ?? NO_TONE,
    expertise,
    language: language ?? SAME_AS_POST,
    avoidPhrases: avoidPhrases.join("\n"),
    samples: samples.map((sample) => ({ text: sample })),
  };
};

const phrasesIn = (lines: string) =>
  lines
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** Empty lines and empty samples say nothing, so they are not kept. */
export const profileOf = (values: VoiceValues): VoiceProfile => ({
  tone: values.tone === NO_TONE ? null : values.tone,
  expertise: values.expertise.trim(),
  language: values.language === SAME_AS_POST ? null : values.language,
  avoidPhrases: phrasesIn(values.avoidPhrases),
  samples: values.samples.map((sample) => sample.text.trim()).filter(Boolean),
});

export const isEmptyVoice = (voice: VoiceProfile) =>
  JSON.stringify(profileOf(valuesOf(voice))) === JSON.stringify(EMPTY_VOICE);

// What is wrong with a field, or true. As `react-hook-form` wants it.
type Check = (value: string) => string | true;

const upTo =
  (limit: number, message: string): Check =>
  (value) =>
    value.trim().length <= limit || message;

export const checkExpertise = upTo(
  EXPERTISE_MAX_CHARS,
  text.errors.expertise({ limit: EXPERTISE_MAX_CHARS }),
);
export const checkSample = upTo(
  WRITING_SAMPLE_MAX_CHARS,
  text.errors.sample({ limit: WRITING_SAMPLE_MAX_CHARS }),
);
export const checkPhrases: Check = (value) => {
  const phrases = phrasesIn(value);
  const index = phrases.findIndex(({ length }) => length > AVOID_PHRASE_MAX_CHARS);
  if (index !== -1) return text.errors.phrase({ number: index + 1, limit: AVOID_PHRASE_MAX_CHARS });
  const isFine = phrases.length <= AVOID_PHRASES_MAX_COUNT;
  return isFine || text.errors.phrases({ limit: AVOID_PHRASES_MAX_COUNT });
};

const inOneList = new Intl.ListFormat("en", { type: "conjunction" });

/** "Tone, language and 2 samples". Null: nothing is set. */
export function voiceSummary(voice: VoiceProfile): string | null {
  const { parts } = text;
  const { tone, expertise, language, avoidPhrases, samples } = voice;
  const names = [
    ...(tone ? [parts.tone] : []),
    ...(expertise ? [parts.expertise] : []),
    ...(language ? [parts.language] : []),
    ...(avoidPhrases.length > 0 ? [parts.avoidPhrases] : []),
    ...(samples.length > 0 ? [parts.samples({ count: samples.length })] : []),
  ];
  // Without the comma before "and", as in the texts of the design.
  const list = inOneList.format(names).replace(", and ", " and ");
  return list === "" ? null : `${list.charAt(0).toUpperCase()}${list.slice(1)}`;
}
