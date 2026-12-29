import { COMMENTS_MAX_COUNT } from "@/shared/config/limits";
import { textBudget } from "@/shared/lib/text-budget";
import {
  DRAFT_TONES,
  type DraftChange,
  type PostContext,
  type VoiceProfile,
} from "@/shared/messaging/contracts";
import type { GenerateRequest } from "@/features/providers/domain/provider";
import { adjustRequest, draftRequest } from "./prompt";

const CHANGES: readonly DraftChange[] = [
  { kind: "shorten" },
  ...DRAFT_TONES.map((tone) => ({ kind: "tone", tone }) as const),
];
const line = { role: "Commenter 999", text: "-" };
/** Every place for text is in use, so that the names of the places count too. */
const FULL: PostContext = {
  origin: "page",
  text: "-",
  target: line,
  comments: Array.from({ length: COMMENTS_MAX_COUNT }, () => line),
  isShortened: true,
  hasMedia: true,
};

const textOf = ({ instructions, input, answer }: GenerateRequest) =>
  [instructions, input, JSON.stringify(answer.schema)].join("");

/** What a request holds beside the texts, for the longest one of drafting. Samples count as texts. */
function longestFixedPart(voice: VoiceProfile | null): string {
  const context = {
    source: FULL,
    voice: voice && { ...voice, samples: voice.samples.map(() => "-") },
  };
  const requests = [
    ...(["comment", "reply"] as const).map((task) => draftRequest({ ...context, task })),
    ...CHANGES.map((change) => adjustRequest({ ...context, text: "-", change })),
  ];
  const parts = requests.map(textOf);
  return parts.reduce((longest, part) => (part.length > longest.length ? part : longest));
}

/**
 * How much text a request of drafting may hold. The same for every kind of request, so that the
 * notice on the screen and the worker say the same. `contextTokens`: null for a cloud model.
 */
export const draftBudget = (contextTokens: number | null, voice: VoiceProfile | null = null) =>
  textBudget(
    contextTokens === null ? null : { contextTokens, fixedParts: [longestFixedPart(voice)] },
  );
