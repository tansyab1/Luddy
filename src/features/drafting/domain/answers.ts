/** What a model must answer, and what of it may be shown (AC-004b). */
import { z } from "zod";
import { DRAFT_MAX_CHARS } from "@/shared/config/limits";
import { DRAFT_ANGLES, type Draft } from "@/shared/messaging/contracts";
import { addressesIn, cleanDraft } from "./text";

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

/** Counted after cleaning: a gap can be longer than the address in its place. */
const shownText = z.string().min(1).max(DRAFT_MAX_CHARS);

const sameWhenRead = (text: string) => text.toLowerCase().replace(/\s+/g, " ");
const areDistinct = (drafts: readonly DraftText[]) =>
  new Set(drafts.map(({ text }) => sameWhenRead(text))).size === drafts.length;

/** For `readAnswer`: three different, clean drafts, or none. */
export const draftsAnswer: z.ZodType<DraftText[]> = draftsShape
  .transform((answer) => DRAFT_ANGLES.map((angle) => ({ angle, text: cleanDraft(answer[angle]) })))
  .pipe(
    z.array(z.strictObject({ angle: z.enum(DRAFT_ANGLES), text: shownText })).refine(areDistinct),
  );

/** For `readAnswer`: the new text. Addresses in `editedText` are the user's own and stay. */
export const adjustedAnswer = (editedText: string): z.ZodType<string> =>
  draftShape.transform(({ text }) => cleanDraft(text, addressesIn(editedText))).pipe(shownText);
