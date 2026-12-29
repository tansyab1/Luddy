import { createSearchSetup } from "@/features/research/application/search-setup";
import { createServiceTest } from "@/features/research/application/service-test";
import { SEARCH_SERVICES } from "@/features/research/infrastructure/search-services";
import type { FeatureWorker, WorkerServices } from "@/shared/messaging/gate";
import type { SecretId } from "@/shared/messaging/contracts";
import type { ProviderType, SearchServiceId } from "@/shared/messaging/errors";
import type { DestinationOf, FeatureJobs } from "@/shared/messaging/jobs";
import { type Vault, VaultError } from "@/shared/storage/vault";
import { createGuardedFetch } from "@/shared/net/guarded-fetch";
import { createConnectionTest } from "./application/connection-test";
import { createContextSize } from "./application/context-size";
import { manageProviders } from "./application/manage";
import { createModelList } from "./application/model-list";
import { isProvider, jobDestination } from "./application/stored-destination";
import { removeProviders } from "./application/remove";
import { providerFailure } from "./domain/errors";
import type { CallContext } from "./domain/provider";
import { ollama } from "./infrastructure/ollama";
import { hasAccess, removeAccess } from "./infrastructure/host-access";
import {
  createOllamaFacts,
  createReadModelFact,
  type ReadModelFact,
} from "./infrastructure/ollama-model-facts";
import type { ProviderDeps } from "./infrastructure/provider-call";
import { createProviders } from "./infrastructure/registry";

/** For every adapter: the guarded network, and what Chrome allows. */
export const providerDeps = (): ProviderDeps => ({
  fetch: createGuardedFetch(),
  hasAccess,
  isOnline: () => navigator.onLine,
});

/** For every line that says where text goes. */
export const modelFactReader = (): ReadModelFact => createReadModelFact(providerDeps());

/** How much text a model can take, asked fresh each time. */
export const contextSizeReader = () =>
  createContextSize(createOllamaFacts(providerDeps()).contextSize);

const isServiceKey = (id: SecretId) => id.startsWith("search:");

export const providersWorker: FeatureWorker = (services) => {
  const manage = manageProviders({ ...services, readModelFact: modelFactReader() });
  const { removeProvider, deleteKey } = removeProviders({ ...services, removeAccess });
  const searchSetup = createSearchSetup(services);
  const listModels = createModelList(ollama(providerDeps()).listModels);
  return {
    "settings.get": () => manage.readSettings(),
    "settings.list-models": ({ message }) => listModels(message),
    "settings.save-provider": ({ message }) => manage.saveProvider(message),
    "settings.use-provider": async ({ message: { provider } }) => {
      await manage.useProvider(provider);
      return {};
    },
    "settings.remove-provider": async ({ message }) => {
      await removeProvider(message);
      return {};
    },
    "secret.set": ({ message }) =>
      (isServiceKey(message.id) ? searchSetup : manage).saveKey(message),
    "secret.delete": async ({ message: { id } }) => {
      await (isServiceKey(id) ? searchSetup.deleteKey(id) : deleteKey(id));
      return {};
    },
  };
};

/** Every adapter of this build, and the saved key for each. For all jobs that call a provider. */
export const providerAccess = ({ vault }: Readonly<{ vault: Pick<Vault, "withSecret"> }>) => ({
  providers: createProviders(providerDeps()),
  withKeyOf: (provider: ProviderType) => lendKey(vault, provider),
  contextTokensOf: contextSizeReader(),
});

/**
 * For a test: the key that was entered last, or else the saved one, and only one of this origin. With
 * neither there is no key, as for an endpoint that has moved and needs none.
 */
export const keyForTest = (vault: Vault) => (owner: ProviderType | SearchServiceId) => {
  let lent: string | null = null;
  const withSecret: Vault["withSecret"] = async (id, origin, work) => {
    lent = null;
    try {
      return await vault.trial.withSecret(id, origin, (key, revision) => {
        lent = revision;
        return work(key, revision);
      });
    } catch (error) {
      if (lent !== null || !(error instanceof VaultError)) throw error;
    }
    try {
      return await vault.withSecret(id, origin, work);
    } catch (error) {
      const isForeign = error instanceof VaultError && error.reason === "wrong_origin";
      throw isForeign ? new VaultError("missing") : error;
    }
  };
  const withKey = isProvider(owner)
    ? lendKey({ withSecret }, owner)
    : lendServiceKey({ withSecret }, owner);
  return { withKey, revision: () => lent };
};

/** One kind of job for both: a provider, or the key of a search service. */
export const providersJobs: FeatureJobs = (services) => {
  const deps = providerDeps();
  const testProvider = createConnectionTest({
    providers: createProviders(deps),
    keyForTest: keyForTest(services.vault),
    recordTest: manageProviders({ ...services, readModelFact: modelFactReader() }).recordTest,
  });
  const testService = createServiceTest({
    services: new Map(SEARCH_SERVICES.map(({ id, create }) => [id, create(deps)])),
    keyForTest: keyForTest(services.vault),
    recordTest: createSearchSetup(services).recordTest,
  });
  return {
    test: (call, context) =>
      (isProvider(call.request.target) ? testProvider : testService)(call, context),
  };
};

/** The place that a job would send to with the settings of this moment. */
export const currentDestination = (services: WorkerServices): DestinationOf =>
  jobDestination({ ...services, readModelFact: modelFactReader() });

/** Lends a saved key to one request. A key that cannot be used is E1, whose action is "Check key". */
const lend =
  (
    vault: Pick<Vault, "withSecret">,
    id: SecretId,
    owner: ProviderType | SearchServiceId,
  ): CallContext["withKey"] =>
  async (origin, work) => {
    try {
      return await vault.withSecret(id, origin, (key) => work(key));
    } catch (error) {
      if (!(error instanceof VaultError)) throw error;
      // A custom endpoint may need no key. Then `work` has not run yet, and it gets an empty one.
      if (owner === "compatible" && error.reason === "missing") return work("");
      const code = error.reason === "work_failed" ? "E9" : "E1";
      throw providerFailure(owner, { code, reason: `key_${error.reason}` });
    }
  };

export const lendKey = (vault: Pick<Vault, "withSecret">, provider: ProviderType) =>
  lend(vault, `provider:${provider}`, provider);

export const lendServiceKey = (vault: Pick<Vault, "withSecret">, service: SearchServiceId) =>
  lend(vault, `search:${service}`, service);
