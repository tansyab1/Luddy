import { Info } from "lucide-react";
import { type RefObject, useEffect, useRef } from "react";
import { PASTED_TEXT_MAX_CHARS } from "@/shared/config/limits";
import { common } from "@/shared/i18n/en/common";
import { Alert } from "./alert";
import { Button } from "./button";
import { Field } from "./field";
import { Textarea } from "./textarea";

const text = common.source;

type Origin = "page" | "selection" | "pasted";

/** Only text that Luddy read itself, and that nobody changed, needs no note (RS-08). */
export const needsTextNote = ({ origin, isChanged }: { origin: Origin; isChanged: boolean }) =>
  origin !== "page" || isChanged;

type SourceField = Readonly<{
  name: string;
  label: string;
  value: string;
  error?: string;
  help?: string;
  isOptional?: boolean;
}>;

type SourceTextProps = Readonly<{
  origin: Origin;
  /** The user changed text that Luddy had read. */
  isChanged?: boolean;
  /** The first field holds the main text. */
  fields: readonly [SourceField, ...SourceField[]];
  onFieldChange: (name: string, value: string) => void;
  /** Shows two lines of the text in place of the fields. */
  isFolded?: boolean;
  /** The text that stands for all of it while it is folded. Without it, the main text. */
  excerpt?: string;
  /** The user wants to change the text: unfold it. Focus moves by itself. */
  onEdit: () => void;
  /** LinkedIn shows only a part of the post. */
  isShortened?: boolean;
  /** The model cannot take all of the text. */
  isTooLong?: boolean;
  /** The button that sends refers to the note with this ID. */
  noteId: string;
}>;

const Excerpt = ({ children, onEdit }: { children: string; onEdit: () => void }) => (
  <div className="flex flex-col items-start gap-1 border-l-2 border-border pl-3">
    <blockquote dir="auto" className="line-clamp-2 w-full text-sm wrap-anywhere">
      {children}
    </blockquote>
    <Button variant="link" size="sm" onClick={onEdit} className="px-0">
      {common.buttons.change}
    </Button>
  </div>
);

const TextNote = ({ id }: { id: string }) => (
  <div className="flex gap-2 rounded-md bg-info-subtle px-3 py-2 text-sm text-foreground">
    <Info aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0 text-info" />
    <p id={id}>{text.note}</p>
  </div>
);

type FieldsProps = Pick<SourceTextProps, "fields" | "onFieldChange"> &
  Readonly<{ firstRef: RefObject<HTMLTextAreaElement | null> }>;

const Fields = ({ fields, onFieldChange, firstRef }: FieldsProps) =>
  fields.map(({ name, label, value, error, help, isOptional = false }, index) => (
    <Field key={name} {...{ label, error, isOptional }} description={help}>
      <Textarea
        ref={index === 0 ? firstRef : undefined}
        value={value}
        maxLength={PASTED_TEXT_MAX_CHARS}
        onChange={(event) => onFieldChange(name, event.target.value)}
      />
    </Field>
  ));

/** The text that Luddy will use: an excerpt, or fields to fill. Order as in RS-08. */
export function SourceText(props: SourceTextProps) {
  const { origin, fields, onFieldChange, noteId } = props;
  const { isChanged = false, isFolded = false, isShortened = false, isTooLong = false } = props;
  const firstField = useRef<HTMLTextAreaElement>(null);
  const wantsFocus = useRef(false);

  // The field may appear only after the parent has unfolded the text.
  useEffect(() => {
    if (!wantsFocus.current || !firstField.current) return;
    wantsFocus.current = false;
    firstField.current.focus();
  });
  const edit = () => {
    wantsFocus.current = isFolded;
    firstField.current?.focus();
    props.onEdit();
  };

  return (
    <div className="flex flex-col gap-3">
      {isFolded ? (
        <Excerpt onEdit={edit}>{props.excerpt ?? fields[0].value}</Excerpt>
      ) : (
        <Fields {...{ fields, onFieldChange }} firstRef={firstField} />
      )}
      {needsTextNote({ origin, isChanged }) && <TextNote id={noteId} />}
      {isShortened && <Alert variant="info">{text.visibleOnly}</Alert>}
      {isTooLong && (
        <Alert
          variant="info"
          actions={
            <Button variant="outline" size="sm" onClick={edit}>
              {common.buttons.editText}
            </Button>
          }
        >
          {text.tooLong}
        </Alert>
      )}
    </div>
  );
}
