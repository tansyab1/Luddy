import { drafting } from "@/shared/i18n/en/drafting";
import type { PublicState } from "@/shared/messaging/contracts";
import { Alert } from "@/shared/ui/alert";
import { Field } from "@/shared/ui/field";
import { InlineQuestion } from "@/shared/ui/inline-question";
import { RadioGroup } from "@/shared/ui/radio-group";
import { SourceText } from "@/shared/ui/source-text";
import type { SourceFields, Task } from "./source-fields";
import type { DraftWork } from "./use-draft-work";

const TASKS = (["comment", "reply"] as const).map((value) => ({
  value,
  title: drafting.task[value],
}));

/** What the page beside the panel means for this tab. */
export const PageNotice = ({
  page,
  isSelectionDiscarded,
  id,
}: {
  page: PublicState["page"];
  isSelectionDiscarded: boolean;
  id: string;
}) => {
  const { messaging, unrecognised, selectionDiscarded } = drafting.page;
  const isMessaging = page === "messaging";
  if (isSelectionDiscarded || isMessaging) {
    return (
      <Alert id={id} variant="warning">
        {isSelectionDiscarded ? selectionDiscarded : messaging}
      </Alert>
    );
  }
  return page === "unrecognised" ? <Alert variant="info">{unrecognised}</Alert> : null;
};

type Text = DraftWork["text"];

/** A comment is preselected. It is a kind of task, not a consent. */
const TaskChoice = ({ text }: { text: Text }) => (
  <Field label={drafting.task.name} isGroup>
    <RadioGroup
      options={TASKS}
      value={text.fields.task}
      onValueChange={(task) => text.change({ task: task as Task })}
      className="flex-row flex-wrap gap-x-6"
    />
  </Field>
);

function fieldsFor({ fields, missing }: Text) {
  const post = {
    name: "post",
    label: drafting.postText,
    value: fields.post,
    ...(missing === "post" && { error: drafting.postTextMissing }),
  };
  const target = {
    name: "target",
    label: drafting.replyTarget,
    value: fields.target,
    ...(missing === "target" && { error: drafting.replyTargetMissing }),
  };
  const others = {
    name: "comments",
    label: drafting.otherComments,
    value: fields.comments,
    help: drafting.otherCommentsHelp,
    isOptional: true,
  };
  return fields.task === "reply" ? ([post, target, others] as const) : ([post, others] as const);
}

type NewTextProps = Readonly<{ text: Pick<Text, "newText">; onAnswered: () => void }>;

/** Text has come while the user was writing. Nothing is replaced before the answer. */
export const NewText = ({ text: { newText }, onAnswered }: NewTextProps) => {
  if (!newText) return null;
  const answer = (choose: () => void) => () => {
    choose();
    onAnswered();
  };
  const keep = answer(newText.keep);
  return (
    <InlineQuestion
      question={drafting.replaceText}
      keep={{ label: drafting.buttons.keepText, onChoose: keep }}
      proceed={{ label: drafting.buttons.useNewText, onChoose: answer(newText.use) }}
      onEscape={keep}
    />
  );
};

type SourceFormProps = Readonly<{ text: Text; fit: DraftWork["fit"]; noteId: string }>;

/** The text to work on, in its own fields, and what is known about it. Order as in RS-08. */
export const SourceForm = ({ text, fit, noteId }: SourceFormProps) => (
  <>
    {!text.isFolded && (
      <>
        <p>{drafting.help}</p>
        <TaskChoice text={text} />
      </>
    )}
    <SourceText
      origin={text.origin}
      isChanged={text.isChanged}
      isFolded={text.isFolded}
      isShortened={text.isShortened}
      isTooLong={fit.isPartial}
      {...(text.fields.task === "reply" && { excerpt: text.fields.target })}
      fields={fieldsFor(text)}
      onFieldChange={(name, value) => text.change({ [name as keyof SourceFields]: value })}
      onEdit={text.unfold}
      noteId={noteId}
    />
    {fit.isWithoutSamples && <Alert variant="info">{drafting.samplesLeftOut}</Alert>}
  </>
);
