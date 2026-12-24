import { useState } from "react";
import { PASTED_TEXT_MAX_CHARS } from "@/shared/config/limits";
import { common } from "@/shared/i18n/en/common";
import { inPage } from "@/shared/i18n/en/in-page";
import { cutAt } from "@/shared/lib/text-budget";
import type { PostContext } from "@/shared/messaging/contracts";
import { Button } from "@/shared/ui/button";
import { FieldError } from "@/shared/ui/field";
import type { Reading } from "../../domain/page-adapter";
import type { CardPage } from "./card-page";

const { target: text } = inPage.card;

export const SelectionNote = () => <p className="text-sm text-muted-foreground">{text.note}</p>;

/** What the user has selected takes the place of what Luddy found. Whose words it is, is not known. */
const answering = (source: PostContext, selected: string): Reading => ({
  source: {
    ...source,
    origin: "selection",
    target: { role: null, text: selected },
  },
  replyTarget: "known",
});

type ReplyTargetProps = Readonly<{
  page: CardPage;
  source: PostContext;
  onChosen: (reading: Reading) => void;
  /** Null: no comment is known, so there is no way around this. */
  onCancel: (() => void) | null;
}>;

/** The user shows which comment is answered (R-010). The selection is read at the click, not before. */
export function ReplyTarget({ page, source, onChosen, onCancel }: ReplyTargetProps) {
  const [isEmpty, setEmpty] = useState(false);
  const choose = () => {
    // Cut first: one endless sign is cut to nothing.
    const selected = cutAt(page.readSelection(), PASTED_TEXT_MAX_CHARS);
    setEmpty(selected === "");
    if (selected !== "") onChosen(answering(source, selected));
  };
  return (
    <div className="flex flex-col items-start gap-3">
      <p>{text.needed}</p>
      {isEmpty && (
        <FieldError id="luddy-no-selection" isAlert>
          {text.empty}
        </FieldError>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={choose}>{inPage.buttons.useSelection}</Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {common.buttons.cancel}
          </Button>
        )}
      </div>
      <SelectionNote />
    </div>
  );
}
