import { type ReactNode, useId } from "react";
import { providers } from "@/shared/i18n/en/providers";
import { research as text } from "@/shared/i18n/en/research";
import { common } from "@/shared/i18n/en/common";
import { type FocusPlan, useOutcomeFocus } from "@/shared/lib/use-focus-plan";
import type { Destination, PublicState, ResearchResult } from "@/shared/messaging/contracts";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { SERVICE_DESCRIPTIONS } from "../domain/search-service";
import { type ShownClaim, VerdictEntry } from "./verdict-entry";

type Search = PublicState["search"];

const Summary = ({ children, planRef }: { children: string; planRef: FocusPlan }) => {
  const id = useId();
  const heading = useOutcomeFocus<HTMLHeadingElement>(planRef);
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 ref={heading} id={id} tabIndex={-1} className="text-lg font-semibold outline-none">
        {text.summary}
      </h3>
      <p dir="auto" className="wrap-anywhere">
        {children}
      </p>
    </section>
  );
};

type ClaimsProps = Readonly<{
  claims: readonly ShownClaim[];
  planRef: FocusPlan;
  /** Stands above the list: why nothing was checked. */
  notice?: ReactNode;
  /** Where the job ended, in place of the count. */
  stopped?: string;
  actionFor?: (claim: ShownClaim) => ReactNode;
  /** Stands below the list: what can be done with the claims together. */
  footer?: ReactNode;
}>;

const Claims = (props: ClaimsProps) => {
  const { claims, planRef, notice, stopped, actionFor, footer } = props;
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h3 id={id} className="text-lg font-semibold">
        {text.claims}
      </h3>
      {notice}
      <p>{stopped ?? (claims.length > 0 ? countOf(claims) : text.nothingToCheck)}</p>
      {claims.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground">{text.aiCanBeWrong}</p>
          <ol className="border-t-2 border-foreground">
            {claims.map((claim, index) => (
              <VerdictEntry
                key={claim.claimId}
                {...{ claim, planRef }}
                number={index + 1}
                action={actionFor?.(claim)}
              />
            ))}
          </ol>
        </>
      )}
      {footer}
    </section>
  );
};

const STATUSES = Object.keys(text.statuses) as ShownClaim["status"][];
function countOf(claims: readonly ShownClaim[]): string {
  const total = claims.length;
  if (claims.every(({ status }) => status === "not-verified")) {
    return text.countNotVerified({ total });
  }
  const found = STATUSES.map(
    (status) => [status, claims.filter((claim) => claim.status === status).length] as const,
  ).filter(([, count]) => count > 0);
  return text.counts({
    total,
    found: found
      .map(([status, count]) => `${count} ${text.statuses[status].toLowerCase()}`)
      .join(", "),
  });
}

/** The count in words, for the eye and for the announcement. */
export const outcomeOf = ({ claims }: Pick<ResearchResult, "claims">): string =>
  claims.length > 0 ? countOf(claims) : text.nothingToCheck;

const Opinions = ({ opinions }: { opinions: readonly string[] }) => {
  const id = useId();
  if (opinions.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="text-lg font-semibold">
        {text.opinions}
      </h3>
      <ul className="flex flex-col gap-2">
        {opinions.map((opinion, index) => (
          <li key={index} className="border-l-2 border-border pl-3">
            <blockquote dir="auto" className="text-sm wrap-anywhere">
              {opinion}
            </blockquote>
          </li>
        ))}
      </ul>
    </section>
  );
};

const OWN_SEARCH: readonly string[] = [providers.names.openai, providers.names.anthropic];

type OpenApp = (route: "providers" | "search") => void;
type ClaimsOnlyProps = Readonly<{
  searchFailed: boolean;
  search: Search;
  destination: Destination;
  onOpenApp: OpenApp;
}>;

/** Why nothing was checked. A model's memory is never offered in its place (R-015). */
const ClaimsOnlyNotice = (props: ClaimsOnlyProps) => {
  const { searchFailed, search, destination, onOpenApp } = props;
  const words = text.claimsOnly;
  if (searchFailed) {
    return (
      <Alert variant="warning" title={words.failed}>
        {words.memory}
      </Alert>
    );
  }
  if (search.source !== "none") {
    return (
      <Alert variant="info" title={words.title}>
        {words.noSearch}
      </Alert>
    );
  }
  // Without a service in this build, only another provider can bring a search (AC-030a).
  const canAdd = SERVICE_DESCRIPTIONS.length > 0 || OWN_SEARCH.includes(destination.providerLabel);
  return (
    <Alert
      variant="info"
      title={words.title}
      actions={
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOpenApp(canAdd ? "search" : "providers")}
        >
          {canAdd ? text.buttons.addSource : common.buttons.switchProvider}
        </Button>
      }
    >
      {words.noSource}
    </Alert>
  );
};

type ResearchResultsProps = Omit<ClaimsOnlyProps, "searchFailed"> &
  Readonly<{
    research: ResearchResult;
    /** Names the text, if another one stands above. */
    name: string | null;
    /** The text above does not say already that a part is missing. */
    saysShortened: boolean;
    planRef: FocusPlan;
    actionFor: (claim: ShownClaim) => ReactNode;
    claimsFooter: ReactNode;
    footer: ReactNode;
  }>;

export function ResearchResults(props: ResearchResultsProps) {
  const { research, name, saysShortened, planRef, actionFor, footer, claimsFooter, ...place } =
    props;
  const { summary, claims, opinions, mode, usage } = research;
  return (
    <div className="flex flex-col gap-6">
      {name && (
        <p dir="auto" className="font-medium wrap-anywhere">
          {name}
        </p>
      )}
      {research.inputShortened && saysShortened && (
        <Alert variant="info">{common.source.visibleOnly}</Alert>
      )}
      <Summary planRef={planRef}>{summary}</Summary>
      <Claims
        {...{ claims, planRef, actionFor }}
        footer={claimsFooter}
        notice={
          mode === "claims-only" && (
            <ClaimsOnlyNotice {...place} searchFailed={research.searchFailed} />
          )
        }
      />
      <Opinions opinions={opinions} />
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">{text.used(usage)}</p>
        {footer}
      </div>
    </div>
  );
}

type StoppedProps = Readonly<{
  summary: string;
  opinions: readonly string[];
  claims: readonly ShownClaim[];
  claimCount: number;
  planRef: FocusPlan;
}>;

/** What was finished before Cancel. It is not stored. */
export const StoppedResults = (props: StoppedProps) => {
  const { summary, opinions, claims, claimCount, planRef } = props;
  const number = Math.min(claims.length + 1, claimCount);
  return (
    <div className="flex flex-col gap-6">
      <Summary planRef={planRef}>{summary}</Summary>
      {claimCount > 0 && (
        <Claims {...{ claims, planRef }} stopped={text.stopped({ number, total: claimCount })} />
      )}
      <Opinions opinions={opinions} />
    </div>
  );
};
