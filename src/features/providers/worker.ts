import type { FeatureWorker, WorkerServices } from "@/shared/messaging/gate";
import type { ProviderType } from "@/shared/messaging/errors";
import type { DestinationOf, FeatureJobs } from "@/shared/messaging/jobs";
import { type Vault, VaultError } from "@/shared/storage/vault";
import { createGuardedFetch } from "@/shared/net/guarded-fetch";
import { createConnectionTest } from "./application/connection-test";
import { manageProviders } from "./application/manage";
import { hasTriedKey, jobDestination } from "./application/stored-destination";
import { providerFailure } from "./domain/errors";
import type { CallContext } from "./domain/provider";
import { createReadModelFact, type ReadModelFact } from "./infrastructure/ollama-model-facts";
import type { ProviderDeps } from "./infrastructure/provider-call";
import { createProviders } from "./infrastructure/registry";

const hasAccess = (origin: string) => chrome.permissions.contains({ origins: [`${origin}/*`] });

const providerDeps = (): ProviderDeps => ({
  fetch: createGuardedFetch(),
  hasAccess,
  isOnline: () => navigator.onLine,
});

/** For every line that says where text goes. */
export const modelFactReader = (): ReadModelFact => createReadModelFact(providerDeps());

export const providersWorker: FeatureWorker = (services) => {
  const manage = manageProviders({ ...services, readModelFact: modelFactReader() });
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
export const providerAccess = ({ vault }: Readonly<{ vault: Pick<Vault, "withSecret"> }>) => ({
  providers: createProviders(providerDeps()),
  withKeyOf: (provider: ProviderType) => lendKey(vault, provider),
});

/** For a test: the key that was just entered, or else the saved one. */
const forTest = (vault: Vault): Pick<Vault, "withSecret"> => ({
  withSecret: async (id, origin, work) =>
    ((await hasTriedKey(vault, id)) ? vault.trial : vault).withSecret(id, origin, work),
});

export const providersJobs: FeatureJobs = (services) => ({
  test: createConnectionTest({
    ...providerAccess({ vault: forTest(services.vault) }),
    recordTest: manageProviders({ ...services, readModelFact: modelFactReader() }).recordTest,
  }),
});

/** The place that a job would send to with the settings of this moment. */
export const currentDestination = (services: WorkerServices): DestinationOf =>
  jobDestination({ ...services, readModelFact: modelFactReader() });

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
      // A custom endpoint may need no key. Then `work` has not run yet, and it gets an empty one.
      if (provider === "compatible" && error.reason === "missing") return work("");
      const code = error.reason === "work_failed" ? "E9" : "E1";
      throw providerFailure(provider, { code, reason: `key_${error.reason}` });
    }
  };
