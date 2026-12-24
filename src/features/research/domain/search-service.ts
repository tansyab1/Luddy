/**
 * What Luddy knows about a search service without its adapter (R-030). The screens read it, so a
 * second service needs no change there. A build without a service holds no description either.
 */
import { HAS_TAVILY } from "@/shared/config/build-parts";
import type { SearchServiceId } from "@/shared/messaging/errors";
import { tavilyDescription } from "./tavily-description";

export type ServiceDescription = Readonly<{
  id: SearchServiceId;
  label: string;
  /** Where queries go. The key is saved for this origin. */
  origin: string;
  pricingUrl: string;
  /** What the service may do with queries, for the first-search notice and the settings (RS-18). */
  dataNotice: string;
}>;

export const SERVICE_DESCRIPTIONS: readonly ServiceDescription[] = HAS_TAVILY
  ? [tavilyDescription]
  : [];

/** The place of a key test. It is fixed, because neither a model nor an address can be chosen. */
export const serviceTestDestinationId = (service: SearchServiceId): string => `search-${service}`;
