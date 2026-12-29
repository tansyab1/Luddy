/** What a model must answer, and what of it may be shown (AC-004b). */
import { z } from "zod";
import { DRAFT_MAX_CHARS } from "@/shared/config/limits";
import { DRAFT_ANGLES, type Draft } from "@/shared/messaging/contracts";
import { addressesIn, cleanDraft } from "./text";
import { withoutTargets } from "./withheld-links";

export type DraftText = Pick<Draft, "angle" | "text">;

/**
 * The shape that the provider is told. One field for each angle, so there can be neither two nor
 * four drafts. The length is left out, because not every provider accepts such a rule.
 */
export const draftsShape = z.strictObject({
  insight: z.string(),
  question: z.string(),
  counterpoint: z.string(),
});
export const draftShape = z.strictObject({ text: z.string() });

/**
 * For the text as it comes from the model, before anything else reads it (SR-21). Far more than a
 * draft with addresses and hidden characters needs. No provider is told about it, as above.
 */
export const ANSWER_TEXT_MAX_CHARS = 20 * DRAFT_MAX_CHARS;
const rawText = z.string().max(ANSWER_TEXT_MAX_CHARS);
const rawDrafts = z.strictObject({ insight: rawText, question: rawText, counterpoint: rawText });

/** Counted after cleaning: a gap can be longer than the address in its place. */
const shownText = (maxChars: number) => z.string().min(1).max(maxChars);

const sameWhenRead = (text: string) => text.toLowerCase().replace(/\s+/g, " ");
const areDistinct = (drafts: readonly DraftText[]) =>
  new Set(drafts.map(({ text }) => sameWhenRead(text))).size === drafts.length;

/** For `readAnswer`: three different, clean drafts, or none. `maxChars`: less if links follow. */
export const draftsAnswer = (maxChars = DRAFT_MAX_CHARS): z.ZodType<DraftText[]> =>
  rawDrafts
    .transform((answer) =>
      DRAFT_ANGLES.map((angle) => ({ angle, text: cleanDraft(answer[angle]) })),
    )
    .pipe(
      z
        .array(z.strictObject({ angle: z.enum(DRAFT_ANGLES), text: shownText(maxChars) }))
        .refine(areDistinct),
    );

/**
 * For `readAnswer`: the new text. Addresses in `editedText` are the user's own and stay. `maxChars`:
 * less if links are put back.
 */
export const adjustedAnswer = (editedText: string, maxChars = DRAFT_MAX_CHARS): z.ZodType<string> =>
  z
    .strictObject({ text: rawText })
    .transform(({ text }) => cleanDraft(withoutTargets(text, editedText), addressesIn(editedText)))
    .pipe(shownText(maxChars));
