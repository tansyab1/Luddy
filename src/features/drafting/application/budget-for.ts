import type { VoiceProfile } from "@/shared/messaging/contracts";
import type { ProviderType } from "@/shared/messaging/errors";
import { LOCAL_CONTEXT_TOKENS } from "@/shared/config/limits";
import { timeLimit } from "@/shared/config/time-limits";
import { draftBudget } from "../domain/draft-budget";

type Place = Readonly<{ providerType: ProviderType; model: string; baseUrl: string }>;
/** Null: the provider has no size that matters here. */
export type ReadContextSize = (
  place: Place & Readonly<{ signal: AbortSignal }>,
) => Promise<number | null>;

/**
 * For the notice before sending. If Ollama does not answer, Luddy assumes its own limit. The job asks
 * again, and refuses if it would have to leave out more than the notice said.
 */
export async function budgetFor(
  place: Place,
  contextSizeOf: ReadContextSize,
  voice: VoiceProfile | null,
) {
  const signal = AbortSignal.timeout(timeLimit("LOCAL_CHECK_TIMEOUT_MS"));
  const tokens = await contextSizeOf({ ...place, signal }).catch(() => LOCAL_CONTEXT_TOKENS);
  return draftBudget(tokens, voice);
}
