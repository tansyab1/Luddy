/** Every state of the drafts, and what stands beside them. */
import { CommandBlock } from "@/shared/ui/command-block";
import { type DraftAdjusting, DraftLedger, type ShownDraft } from "@/shared/ui/draft-ledger";
import { InlineQuestion } from "@/shared/ui/inline-question";
import { Group, LONG_WORD } from "./parts";

const nothing = () => undefined;
const drafts = (name: string, text: string): readonly ShownDraft[] => [
  { draftId: `${name}-1`, angle: "insight", text, editedText: null },
  { draftId: `${name}-2`, angle: "question", text: `Why ${LONG_WORD}?`, editedText: null },
];
const idle: DraftAdjusting = {
  ...{ last: null, isBusy: false, isBlocked: false, isCancelled: false, notice: null },
  ...{ adjusted: new Map(), describedBy: "line-0" },
  ...{ change: nothing, cancel: nothing, undo: nothing },
};
const STATES: Readonly<Record<string, Partial<DraftAdjusting>>> = {
  rest: {},
  busy: { last: { draftId: "busy-1", kind: "shorten" }, isBusy: true },
  adjusted: { adjusted: new Map([["adjusted-1", "tone" as const]]) },
  blocked: { isBlocked: true },
};

export const DraftsSection = () => (
  <>
    <Group name="draft-ledger">
      {Object.entries(STATES).map(([name, state]) => (
        <DraftLedger
          key={name}
          surface={name === "rest" ? "page" : "panel"}
          drafts={drafts(name, `Fewer handovers explain it. [your own example] ${LONG_WORD}`)}
          unsaved={new Set(name === "adjusted" ? ["adjusted-1"] : [])}
          adjusting={{ ...idle, ...state }}
          onEdit={nothing}
          onCopied={nothing}
        />
      ))}
    </Group>
    <Group name="inline-question">
      <InlineQuestion
        question="New drafts will replace your edits."
        keep={{ label: "Keep editing", onChoose: nothing }}
        proceed={{ label: "Replace edits", onChoose: nothing }}
        onEscape={nothing}
      />
    </Group>
    <Group name="command-block">
      <CommandBlock label="Value for Ollama" command={`MADE_UP=chrome-extension://${LONG_WORD}`} />
    </Group>
  </>
);
