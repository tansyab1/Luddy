import type { FeatureWorker, WorkerServices } from "@/shared/messaging/gate";
import type { ProviderType } from "@/shared/messaging/errors";
import type { DestinationOf, FeatureJobs } from "@/shared/messaging/jobs";
import { type Vault, VaultError } from "@/shared/storage/vault";
import { jobDestination } from "./application/stored-destination";
import { providerFailure } from "./domain/errors";
import type { CallContext } from "./domain/provider";

export const providersWorker: FeatureWorker = () => ({});

export const providersJobs: FeatureJobs = () => ({});

/** The place that a job would send to with the settings of this moment. */
export const currentDestination = ({ state }: WorkerServices): DestinationOf =>
  jobDestination(state);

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
