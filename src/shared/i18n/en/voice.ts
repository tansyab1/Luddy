import type { VoiceProfile } from "@/shared/messaging/contracts";
import { countOf, formatNumber } from "../format";

type Tone = NonNullable<VoiceProfile["tone"]>;
type Language = NonNullable<VoiceProfile["language"]>;

/** RS-20, in this order. */
const languages: readonly (readonly [Language, string])[] = [
  ["ar", "Arabic"],
  ["zh-Hans", "Chinese (Simplified)"],
  ["zh-Hant", "Chinese (Traditional)"],
  ["da", "Danish"],
  ["nl", "Dutch"],
  ["en", "English"],
  ["fi", "Finnish"],
  ["fr", "French"],
  ["de", "German"],
  ["hi", "Hindi"],
  ["id", "Indonesian"],
  ["it", "Italian"],
  ["ja", "Japanese"],
  ["ko", "Korean"],
  ["no", "Norwegian"],
  ["pl", "Polish"],
  ["pt", "Portuguese"],
  ["ru", "Russian"],
  ["es", "Spanish"],
  ["sv", "Swedish"],
  ["th", "Thai"],
  ["tr", "Turkish"],
  ["uk", "Ukrainian"],
  ["vi", "Vietnamese"],
];
const tones: readonly (readonly [Tone, string])[] = [
  ["warm", "Warm"],
  ["direct", "Direct"],
  ["formal", "Formal"],
  ["conversational", "Conversational"],
];

type Limit = Readonly<{ limit: number }>;
type Numbered = Readonly<{ number: number }>;
const shortenTo = ({ limit }: Limit) => `Shorten it to ${formatNumber(limit)} characters.`;

/** ST3, and the same form in OB4. */
export const voice = {
  fields: {
    tone: "Tone",
    expertise: "Expertise",
    language: "Draft language",
    avoidPhrases: "Phrases to avoid",
    samples: "Writing samples",
    sample: ({ number }: Numbered) => `Sample ${number}`,
  },
  help: {
    expertise:
      "What you know well, for example supply chain planning. Luddy will not claim experience you have not written here.",
    avoidPhrases: "One on each line.",
    samples: "Use your own writing. Samples are sent to your AI with each draft request.",
  },
  noTone: "No preference",
  sameAsPost: "Same as the post",
  tones,
  languages,
  errors: {
    expertise: (limit: Limit) => `This text is too long. ${shortenTo(limit)}`,
    sample: (limit: Limit) => `This sample is too long. ${shortenTo(limit)}`,
    phrase: ({ number, limit }: Numbered & Limit) =>
      `Phrase ${number} is too long. ${shortenTo({ limit })}`,
    phrases: ({ limit }: Limit) => `Use up to ${limit} phrases.`,
  },
  /** What the profile holds, for the line that lists it. */
  parts: {
    tone: "tone",
    expertise: "expertise",
    language: "language",
    avoidPhrases: "phrases to avoid",
    samples: ({ count }: Readonly<{ count: number }>) =>
      countOf(count, { one: "sample", other: "samples" }),
  },
  set: ({ parts }: Readonly<{ parts: string }>) => `${parts} set`,
  empty: "No voice set. Drafts use the post's language and a neutral tone.",
  unsaved: "You have unsaved changes",
  notSaved: "Your voice could not be saved. Your text is still here. Try again.",
  damaged: "Your voice profile is damaged and cannot be read. Clear it and write it again.",
  clear: {
    title: "Clear your voice?",
    text: "This deletes your voice profile, and what you have not saved on this page. Drafts then use the post's language and a neutral tone.",
    failed:
      "The voice profile could not be deleted. Try again. If it fails again, removing Luddy from Chrome deletes its data.",
  },
  setup: {
    optional: "Everything here is optional.",
    skipped: "You can add your voice later in Settings.",
  },
  buttons: {
    save: "Save voice",
    saveAndFinish: "Save and finish",
    skip: "Skip",
    clear: "Clear voice",
    addSample: "Add a sample",
    removeSample: ({ number }: Numbered) => `Remove sample ${number}`,
  },
} as const;
