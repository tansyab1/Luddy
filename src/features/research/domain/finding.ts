import type { CheckedClaim, UnverifiedClaim } from "@/shared/messaging/contracts";

/** A claim whose search has run. It can go into drafts if it has at least one registered source. */
export type FindingClaim = Exclude<CheckedClaim, { status: "not-checked" }>;

export const hasSource = (claim: CheckedClaim | UnverifiedClaim): claim is FindingClaim =>
  "sources" in claim && claim.sources.length > 0;
