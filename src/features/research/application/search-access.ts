/** The one place that starts a search, with the provider or with a search service. */
import { type CallContext, contextFor } from "@/features/providers/domain/provider";
import type { PublicState } from "@/shared/messaging/contracts";
import { AppFailure, type ProviderType, type SearchServiceId } from "@/shared/messaging/errors";
import type { JobDestination } from "@/shared/messaging/jobs";
import type { ClaimQuery, Evidence, EvidenceSource } from "../domain/evidence";
import { notAvailable } from "./ask-model";

type SearchSource = PublicState["search"]["source"];
type ServiceContext = Pick<CallContext, "signal" | "withKey">;

export type SearchOptions = Readonly<{
  /** The providers that search themselves. */
  native: ReadonlyMap<ProviderType, EvidenceSource>;
  services: ReadonlyMap<SearchServiceId, EvidenceSource<ServiceContext>>;
  withKeyOf: (provider: ProviderType) => CallContext["withKey"];
  withServiceKeyOf: (service: SearchServiceId) => CallContext["withKey"];
  /** The source whose first-search notice the user has accepted. */
  readNoticeAcceptedFor: () => Promise<SearchSource | null>;
}>;

export type SearchAccess = Readonly<{
  /** Fails unless the user has accepted the notice for the source that is used now (AC-014e). */
  requireNotice: (to: JobDestination) => Promise<void>;
  search: (query: ClaimQuery, signal: AbortSignal, to: JobDestination) => Promise<Evidence>;
}>;

export function createSearchAccess(options: SearchOptions): SearchAccess {
  const { native, services, withKeyOf, withServiceKeyOf, readNoticeAcceptedFor } = options;
  return {
    requireNotice: async ({ searchSource }) => {
      if (searchSource === "none" || (await readNoticeAcceptedFor()) === searchSource) return;
      throw new AppFailure({ code: "policy", reason: "notice_needed" });
    },
    search: async (query, signal, to) => {
      const { providerType, searchSource } = to;
      if (searchSource === "none") throw new AppFailure({ code: "E9", reason: "no_search" });
      if (searchSource === "native") {
        const own = providerType && native.get(providerType);
        if (!own) throw notAvailable();
        return own.search(query, contextFor(to, signal, withKeyOf(providerType)));
      }
      const service = services.get(searchSource);
      if (!service) throw notAvailable();
      return service.search(query, { signal, withKey: withServiceKeyOf(searchSource) });
    },
  };
}
