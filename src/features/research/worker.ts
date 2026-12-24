import { lendServiceKey, providerAccess, providerDeps } from "@/features/providers/worker";
import type { FeatureWorker } from "@/shared/messaging/gate";
import type { FeatureJobs } from "@/shared/messaging/jobs";
import { createResearchJobs } from "./application/research-jobs";
import { createNativeSearch } from "./infrastructure/native-search";
import { SEARCH_SERVICES } from "./infrastructure/search-services";

export const researchWorker: FeatureWorker = () => ({});

export const researchJobs: FeatureJobs = (services) => {
  const { state, vault, session } = services;
  const deps = providerDeps();
  return createResearchJobs({
    ...providerAccess(services),
    session,
    native: createNativeSearch(deps),
    services: new Map(SEARCH_SERVICES.map(({ id, create }) => [id, create(deps)])),
    withServiceKeyOf: (service) => lendServiceKey(vault, service),
    readNoticeAcceptedFor: async () => {
      const settings = await state.readSettings();
      return settings.status === "ok" ? settings.value.searchNoticeAcceptedFor : null;
    },
  });
};
