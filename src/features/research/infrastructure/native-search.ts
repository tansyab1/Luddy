import type { ProviderDeps } from "@/features/providers/infrastructure/provider-call";
import type { ProviderType } from "@/shared/messaging/errors";
import type { EvidenceSource } from "../domain/evidence";
import { anthropicSearch } from "./anthropic-search";
import { openaiSearch } from "./openai-search";

/** The providers with a search of their own. One request for each claim. */
export const createNativeSearch = (deps: ProviderDeps): ReadonlyMap<ProviderType, EvidenceSource> =>
  new Map([
    ["openai", openaiSearch(deps)],
    ["anthropic", anthropicSearch(deps)],
  ]);
