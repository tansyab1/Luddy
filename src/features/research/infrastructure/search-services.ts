/**
 * The search services of this build (R-030). A service is one file with its adapter, one with its
 * description for the screens, and one entry in the list here and in `domain/search-service.ts`.
 * Whether a release may contain one is an open decision of the owner; a production build has none
 * unless it is told so.
 */
import type { CallContext } from "@/features/providers/domain/provider";
import type { ProviderDeps } from "@/features/providers/infrastructure/provider-call";
import { HAS_TAVILY } from "@/shared/config/build-parts";
import type { EvidenceSource } from "../domain/evidence";
import type { ServiceDescription } from "../domain/search-service";
import { tavilyDescription } from "../domain/tavily-description";
import { createTavily } from "./tavily";

/** It has no model. */
export type ServiceContext = Pick<CallContext, "signal" | "withKey">;

export type SearchAdapter = EvidenceSource<ServiceContext> &
  Readonly<{
    /** Shows that the key works, without a search. */
    test: (context: ServiceContext) => Promise<void>;
  }>;
export type SearchService = ServiceDescription &
  Readonly<{ create: (deps: ProviderDeps) => SearchAdapter }>;

export const SEARCH_SERVICES: readonly SearchService[] = HAS_TAVILY
  ? [{ ...tavilyDescription, create: createTavily }]
  : [];
