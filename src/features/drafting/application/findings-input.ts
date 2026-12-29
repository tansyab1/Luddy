import { chosenClaims, refusedFindings } from "@/features/research/application/findings-intent";
import type { FindingClaim } from "@/features/research/domain/finding";
import type { PostContext } from "@/shared/messaging/contracts";
import { isSameText, textOfResearch } from "@/shared/messaging/same-text";
import type { SessionStore } from "@/shared/storage/session-store";
import { linksOf, type SourceLinks } from "../domain/findings";

export type Findings = Readonly<{
  claims: readonly FindingClaim[];
  /** What code writes below each draft. Null: the user did not ask for links. */
  links: SourceLinks | null;
}>;
export const NO_FINDINGS: Findings = { claims: [], links: null };

type Asked = Readonly<{ tabId: number; intentId: string; source: PostContext }>;

/**
 * What a draft may use. The intent is used up first, so that a second request with it finds nothing,
 * and everything it names is looked up again, because the tab may have changed since (SR-29).
 */
export async function takeFindings(
  session: Pick<SessionStore, "takeIntent" | "readWorkspace">,
  { tabId, intentId, source }: Asked,
): Promise<Findings> {
  const intent = await session.takeIntent(tabId, intentId);
  if (!intent) throw refusedFindings();
  const stored = await session.readWorkspace(tabId);
  const workspace = stored.status === "ok" ? stored.value : null;
  if (!workspace || !isSameText(textOfResearch(workspace), source)) throw refusedFindings();
  const claims = chosenClaims(workspace, intent);
  return { claims, links: intent.includeLinks ? linksOf(claims) : null };
}
