/**
 * The search services of this build (R-030). A service is one file with its adapter and this
 * description, and one entry in the list below. Whether a release may contain one is an open decision
 * of the owner; a production build has none unless it is told so.
 */
import type { CallContext } from "@/features/providers/domain/provider";
import type { ProviderDeps } from "@/features/providers/infrastructure/provider-call";
import { HAS_TAVILY } from "@/shared/config/build-parts";
import type { SearchServiceId } from "@/shared/messaging/errors";
import type { EvidenceSource } from "../domain/evidence";
import { tavily } from "./tavily";

/** It has no model. */
export type ServiceContext = Pick<CallContext, "signal" | "withKey">;

export type SearchService = Readonly<{
  id: SearchServiceId;
  label: string;
  /** Where queries go. The key is saved for this origin. */
  origin: string;
  pricingUrl: string;
  /** What the service may do with queries, for the first-search notice and the settings (RS-18). */
  dataNotice: string;
  create: (deps: ProviderDeps) => EvidenceSource<ServiceContext> &
    Readonly<{
      /** Shows that the key works, without a search. */
      test: (context: ServiceContext) => Promise<void>;
    }>;
}>;

export const SEARCH_SERVICES: readonly SearchService[] = HAS_TAVILY ? [tavily] : [];
