/** Code, not the model, decides what a claim is shown as (SR-13). */
import type { CheckedClaim, UnverifiedClaim } from "@/shared/messaging/contracts";
import type { Comparison, FoundClaim } from "./answers";
import { type Evidence, type RegisteredSource, sourceOf } from "./evidence";

export type NumberedClaim = FoundClaim & Readonly<{ claimId: string }>;
type Registry = readonly RegisteredSource[];
type Checked<Status> = Extract<CheckedClaim, { status: Status }>;

export const insufficient = (
  { claimId, text, query }: NumberedClaim,
  registry: Registry,
): Checked<"insufficient"> => ({
  claimId,
  text,
  query,
  status: "insufficient",
  sources: registry.map(sourceOf),
});

/** What the comparison has seen. */
export type Compared = Readonly<{ registry: Registry }> & Pick<Evidence, "summarisedBy">;

/**
 * Supported, disputed or mixed needs a reason and at least one source of this claim's own search
 * whose words the comparison has seen. Everything else is insufficient evidence.
 */
export function verdictOf(
  claim: NumberedClaim,
  { registry, summarisedBy }: Compared,
  { status, reason, sourceIds }: Comparison,
): CheckedClaim {
  const named = new Set(sourceIds);
  const [first, ...others] = registry
    .filter(({ sourceId, excerpt }) => excerpt !== "" && named.has(sourceId))
    .map(sourceOf);
  if (status === "insufficient" || reason === "" || !first) return insufficient(claim, registry);
  const { claimId, text } = claim;
  return { claimId, text, status, reason, summarisedBy, sources: [first, ...others] };
}

/** The check of this claim has not finished. */
export const notChecked = ({ claimId, text, query }: NumberedClaim): Checked<"not-checked"> => ({
  claimId,
  text,
  query,
  status: "not-checked",
});

/** No search, so no verdict: this type has no place for one (R-015). */
export const notVerified = ({ claimId, text, query }: NumberedClaim): UnverifiedClaim => ({
  claimId,
  text,
  query,
  status: "not-verified",
});
