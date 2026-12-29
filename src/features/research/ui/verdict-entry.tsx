import { Check, CircleDashed, CircleQuestionMark, Diff, type LucideIcon, X } from "lucide-react";
import type { ReactNode } from "react";
import { providers } from "@/shared/i18n/en/providers";
import { research as text } from "@/shared/i18n/en/research";
import { cn } from "@/shared/lib/cn";
import { type FocusPlan, useOutcomeFocus } from "@/shared/lib/use-focus-plan";
import type { CheckedClaim, UnverifiedClaim } from "@/shared/messaging/contracts";
import { CopyQuery } from "./copy-query";
import { SourceList } from "./source-list";

export type ShownClaim = CheckedClaim | UnverifiedClaim;

/** Shape first, then the label, then colour (design system, "Verdict colours"). */
const LOOKS: Record<ShownClaim["status"], Readonly<{ Icon: LucideIcon; color: string }>> = {
  supported: { Icon: Check, color: "text-verdict-supported" },
  disputed: { Icon: X, color: "text-verdict-disputed" },
  mixed: { Icon: Diff, color: "text-verdict-mixed" },
  insufficient: { Icon: CircleQuestionMark, color: "text-verdict-insufficient" },
  "not-checked": { Icon: CircleDashed, color: "text-verdict-unverified" },
  "not-verified": { Icon: CircleDashed, color: "text-verdict-unverified" },
};

type HeadingProps = Readonly<{
  status: ShownClaim["status"];
  number: number;
  planRef: FocusPlan;
}>;

/** Give it the status as `key`: a claim that was just checked takes the focus from its Cancel. */
const StatusHeading = ({ status, number, planRef }: HeadingProps) => {
  const heading = useOutcomeFocus<HTMLHeadingElement>(planRef);
  const { Icon, color } = LOOKS[status];
  return (
    <h4
      ref={heading}
      tabIndex={-1}
      className={cn("flex items-center gap-2 text-sm font-semibold outline-none", color)}
    >
      <Icon aria-hidden="true" strokeWidth={1.75} className="size-verdict-icon-size shrink-0" />
      <span>
        <span className="sr-only">{text.claimNumber({ number })}</span> {text.statuses[status]}
      </span>
    </h4>
  );
};

/** Why a claim has its status, with the sources or with a search that the user can do. */
const Grounds = ({ claim }: { claim: ShownClaim }) => {
  switch (claim.status) {
    case "supported":
    case "disputed":
    case "mixed":
      return (
        <>
          <p dir="auto" className="text-sm wrap-anywhere">
            {claim.reason}
          </p>
          {claim.summarisedBy && (
            <p className="text-sm text-muted-foreground">
              {text.summarisedBy({ provider: providers.names[claim.summarisedBy] })}
            </p>
          )}
          <SourceList title={text.sources} sources={claim.sources} />
        </>
      );
    case "insufficient":
      return (
        <>
          <p className="text-sm">{text.insufficient}</p>
          {claim.sources.length > 0 && (
            <SourceList title={text.notConclusive} sources={claim.sources} />
          )}
          <CopyQuery label={text.searchYourself} query={claim.query} />
        </>
      );
    case "not-checked":
      return <p className="text-sm">{text.notChecked}</p>;
    case "not-verified":
      return <CopyQuery label={text.suggestedSearch} query={claim.query} />;
  }
};

type VerdictEntryProps = Readonly<{
  claim: ShownClaim;
  number: number;
  planRef: FocusPlan;
  /** What can be done about a claim that was not reached. */
  action?: ReactNode;
}>;

/** One row of the ledger: the claim, what was found, and on what it rests (FR-12, FR-13). */
export const VerdictEntry = ({ claim, number, planRef, action }: VerdictEntryProps) => (
  <li className="flex border-b border-b-hairline py-4">
    <span
      aria-hidden="true"
      className="w-margin-column-width-compact shrink-0 text-sm text-muted-foreground tabular-nums @regular:w-margin-column-width"
    >
      {number}
    </span>
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <StatusHeading key={claim.status} {...{ status: claim.status, number, planRef }} />
      <blockquote dir="auto" className="wrap-anywhere">
        {claim.text}
      </blockquote>
      <Grounds claim={claim} />
      {action}
    </div>
  </li>
);
