import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import type { StartOutcome } from "@/features/drafting/ui/use-draft-work";
import { common } from "@/shared/i18n/en/common";
import { findings as text } from "@/shared/i18n/en/findings";
import type { ResearchResult } from "@/shared/messaging/contracts";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { FieldError } from "@/shared/ui/field";
import { hasSource } from "../domain/finding";
import type { Drafter } from "./draft-with-findings";
import type { ShownClaim } from "./verdict-entry";

const OPENER = "[data-action=use-findings]";
const FIRST_BOX = "[data-finding]";

/** Moves the focus after the next render: the button that was pressed is gone by then. */
function useFocusAfter() {
  const wanted = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (wanted.current !== null) document.querySelector<HTMLElement>(wanted.current)?.focus();
    wanted.current = null;
  });
  return (selector: string) => {
    wanted.current = selector;
  };
}

type Options = Readonly<{
  research: ResearchResult;
  drafter: Drafter;
  /** The destination line and the notes that a button which sends refers to. */
  describedBy: string;
  onDrafting: (outcome: StartOutcome) => void;
}>;

/** Which claims are chosen. Null: the boxes are not shown. */
function useChoice(claims: readonly ShownClaim[]) {
  const [ids, setIds] = useState<readonly string[] | null>(null);
  const [includeLinks, setIncludeLinks] = useState(false);
  const [isMissing, setMissing] = useState(false);
  const clear = (next: readonly string[] | null) => {
    setIds(next);
    setIncludeLinks(false);
    setMissing(false);
  };
  return {
    ...{ includeLinks, setIncludeLinks, isMissing, setMissing },
    isOpen: ids !== null,
    // In the order of the list, whatever was chosen first.
    chosen: claims.filter(hasSource).filter(({ claimId }) => ids?.includes(claimId)),
    has: (claimId: string) => ids?.includes(claimId) ?? false,
    choose: (claimId: string, isChosen: boolean) => {
      const others = (ids ?? []).filter((one) => one !== claimId);
      setIds(isChosen ? [...others, claimId] : others);
      setMissing(false);
    },
    open: () => clear([]),
    close: () => clear(null),
  };
}

type ControlsProps = Options &
  Readonly<{
    choice: ReturnType<typeof useChoice>;
    errorId: string;
    focusAfter: (selector: string) => void;
  }>;

/** Off unless the user wants them. */
const LinksChoice = ({ choice }: Pick<ControlsProps, "choice">) => {
  const helpId = useId();
  return (
    <div className="flex flex-col gap-1">
      <Checkbox
        checked={choice.includeLinks}
        aria-describedby={helpId}
        onCheckedChange={(checked) => choice.setIncludeLinks(checked === true)}
      >
        {text.links}
      </Checkbox>
      <p id={helpId} className="pl-8 text-sm text-muted-foreground">
        {text.linksHelp}
      </p>
    </div>
  );
};

/** Below the claims: links or not, and the button that sends. */
const Controls = (props: ControlsProps) => {
  const { research, drafter, describedBy, onDrafting, choice, errorId, focusAfter } = props;
  const [titleId, partId] = [useId(), useId()];
  const { chosen, includeLinks, isMissing } = choice;
  const isPartial = drafter.isPartialWith(chosen);
  const start = () => {
    if (chosen.length === 0) {
      choice.setMissing(true);
      focusAfter(FIRST_BOX);
      return;
    }
    const { researchId } = research;
    const outcome = drafter.start({ researchId, claims: chosen, includeLinks });
    if (outcome !== "off") onDrafting(outcome);
  };
  const cancel = () => {
    choice.close();
    focusAfter(OPENER);
  };
  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-3">
      <p id={titleId} className="font-medium">
        {text.title}
      </p>
      {isMissing && (
        <FieldError id={errorId} isAlert>
          {text.noneChosen}
        </FieldError>
      )}
      <LinksChoice choice={choice} />
      {isPartial && (
        <Alert id={partId} variant="warning">
          {common.source.tooLong}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={drafter.isBlocked}
          aria-describedby={isPartial ? `${describedBy} ${partId}` : describedBy}
          onClick={start}
        >
          {text.buttons.draft({ count: chosen.length })}
        </Button>
        <Button variant="outline" onClick={cancel}>
          {common.buttons.cancel}
        </Button>
      </div>
    </div>
  );
};

/**
 * FR-27: drafts from findings that the user picks. Nothing is chosen beforehand, and nothing that a
 * page or a model has written can choose or send. `isOffered`: the result is about the text above.
 */
export function useFindingsPicker({ isOffered, ...options }: Options & { isOffered: boolean }) {
  const { claims } = options.research;
  const choice = useChoice(claims);
  const errorId = useId();
  const focusAfter = useFocusAfter();
  const canUse = isOffered && claims.some(hasSource);
  const boxFor = (claim: ShownClaim): ReactNode => {
    if (!canUse || !choice.isOpen || !hasSource(claim)) return null;
    const number = claims.findIndex(({ claimId }) => claimId === claim.claimId) + 1;
    return (
      <Checkbox
        data-finding=""
        checked={choice.has(claim.claimId)}
        aria-invalid={choice.isMissing || undefined}
        aria-describedby={choice.isMissing ? errorId : undefined}
        onCheckedChange={(checked) => choice.choose(claim.claimId, checked === true)}
      >
        {text.use({ number })}
      </Checkbox>
    );
  };
  const open = () => {
    choice.open();
    focusAfter(FIRST_BOX);
  };
  const opener = (
    <Button
      variant="outline"
      data-action="use-findings"
      className="self-start"
      disabled={options.drafter.isBlocked}
      onClick={open}
    >
      {text.buttons.use}
    </Button>
  );
  const controls = choice.isOpen ? (
    <Controls {...{ ...options, choice, errorId, focusAfter }} />
  ) : (
    opener
  );
  return { boxFor, controls: canUse && controls };
}
