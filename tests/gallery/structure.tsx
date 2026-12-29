/** Every variant and state of Tabs, Accordion and AlertDialog. */
import { type ReactNode, useState } from "react";
import { Accordion } from "@/shared/ui/accordion";
import { AlertDialog } from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Tabs } from "@/shared/ui/tabs";
import { Group, LONG_WORD } from "./parts";

const TABS = [
  { value: "draft", label: "Draft", content: <p>Paste a post to draft a comment.</p> },
  { value: "research", label: "Research", content: <p>Paste a post to check its claims.</p> },
];

const LONG_DRAFT =
  "Small teams do ship more often, and I think the reason is fewer handovers, not more hours. When one group owns a change from the idea to the release, nobody has to wait for a meeting to go on.";
const DRAFTS = [
  { value: "insight", label: "Add insight", text: LONG_DRAFT },
  { value: "question", label: "Ask a question", text: LONG_DRAFT.replace("Small", "Do small") },
  { value: "counterpoint", label: "Offer a counterpoint", text: LONG_WORD.repeat(4) },
].map((draft) => ({ ...draft, preview: draft.text, content: <p>{draft.text}</p> }));

const Ledgers = () => {
  const [open, setOpen] = useState("insight");
  return (
    <Group name="accordion">
      <Accordion headingLevel={3} items={DRAFTS} value={open} onValueChange={setOpen} />
      <div data-gallery="accordion-narrow" className="max-w-compact">
        <Accordion headingLevel={3} items={DRAFTS} value="" onValueChange={() => undefined} />
      </div>
    </Group>
  );
};

type QuestionProps = { opener: string; isBusy?: boolean; error?: string; children: ReactNode };

const Question = ({ opener, children, ...state }: QuestionProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <>
      <Button variant="outline" onClick={() => setIsOpen(true)}>
        {opener}
      </Button>
      <AlertDialog
        {...state}
        open={isOpen}
        title="Delete your voice profile?"
        confirmLabel="Delete voice profile"
        onConfirm={close}
        onCancel={close}
      >
        {children}
      </AlertDialog>
    </>
  );
};

const Dialogs = () => (
  <Group name="alert-dialog">
    <div className="flex flex-wrap gap-3">
      <Question opener="Open the dialog">Drafts will use no saved tone from now on.</Question>
      <Question opener="Open while it fails" error="Luddy could not delete it. Try again.">
        Drafts will use no saved tone from now on.
      </Question>
      {/* It cannot be closed, as in the product. Reload the page. */}
      <Question opener="Open while it works" isBusy>
        Drafts will use no saved tone from now on.
      </Question>
    </div>
  </Group>
);

export const StructureSection = () => {
  const [tab, setTab] = useState("draft");
  return (
    <>
      <Group name="tabs">
        <Tabs aria-label="Side panel" items={TABS} value={tab} onValueChange={setTab} />
      </Group>
      <Ledgers />
      <Dialogs />
    </>
  );
};
