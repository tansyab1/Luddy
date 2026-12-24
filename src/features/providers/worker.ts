import type { FeatureWorker, WorkerServices } from "@/shared/messaging/gate";
import type { ProviderType } from "@/shared/messaging/errors";
import type { DestinationOf, FeatureJobs } from "@/shared/messaging/jobs";
import { type Vault, VaultError } from "@/shared/storage/vault";
import { createGuardedFetch } from "@/shared/net/guarded-fetch";
import { createConnectionTest } from "./application/connection-test";
import { manageProviders } from "./application/manage";
import { jobDestination } from "./application/stored-destination";
import { providerFailure } from "./domain/errors";
import type { CallContext } from "./domain/provider";
import { createProviders } from "./infrastructure/registry";

const hasAccess = (origin: string) => chrome.permissions.contains({ origins: [`${origin}/*`] });

export const providersWorker: FeatureWorker = (services) => {
  const manage = manageProviders(services);
  return {
    "settings.save-provider": ({ message }) => manage.saveProvider(message),
    "settings.use-provider": async ({ message: { provider } }) => {
      await manage.useProvider(provider);
      return {};
    },
    "secret.set": ({ message }) => manage.saveKey(message),
  };
};

/** Every adapter of this build, and the saved key for each. For all jobs that call a provider. */
export const providerAccess = ({ vault }: Pick<WorkerServices, "vault">) => ({
  providers: createProviders({
    fetch: createGuardedFetch(),
    hasAccess,
    isOnline: () => navigator.onLine,
  }),
  withKeyOf: (provider: ProviderType) => lendKey(vault, provider),
});

export const providersJobs: FeatureJobs = (services) => ({
  test: createConnectionTest({
    ...providerAccess(services),
    recordTest: manageProviders(services).recordTest,
  }),
});

/** The place that a job would send to with the settings of this moment. */
export const currentDestination = (services: WorkerServices): DestinationOf =>
  jobDestination(services);

/**
 * Lends the saved key of a provider to one request. A key that cannot be used is E1, whose action is
 * "Check key".
 */
export const lendKey =
  (vault: Pick<Vault, "withSecret">, provider: ProviderType): CallContext["withKey"] =>
  async (origin, work) => {
    try {
      return await vault.withSecret(`provider:${provider}`, origin, work);
    } catch (error) {
      if (!(error instanceof VaultError)) throw error;
      const code = error.reason === "work_failed" ? "E9" : "E1";
      throw providerFailure(provider, { code, reason: `key_${error.reason}` });
    }
  };
