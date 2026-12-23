/** Saving and choosing providers. Everything that a screen sends is checked again here. */
import type { Destination, RequestFrom } from "@/shared/messaging/contracts";
import { AppFailure, type ProviderType } from "@/shared/messaging/errors";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { ProviderConfig, ReadResult } from "@/shared/storage/records";
import { providerAddress } from "../domain/addresses";
import { publicDestination } from "../domain/destination";
import { PROVIDERS_IN_BUILD } from "../infrastructure/registry";
import { storedDestination } from "./stored-destination";

type ProviderFields = Pick<
  RequestFrom<"app", "settings.save-provider">,
  "provider" | "model" | "baseUrl"
>;
type KeyFields = Pick<RequestFrom<"app", "secret.set">, "id" | "value" | "keyMode">;
type JsonMode = ProviderConfig["jsonMode"];

const refusal = (reason: string) => new AppFailure({ code: "E9", reason });

/** A test says something about one model at one address only. */
function lastTestOf(
  stored: ReadResult<ProviderConfig>,
  { model, baseUrl }: ProviderFields,
): Pick<ProviderConfig, "jsonMode" | "lastTestedAt"> {
  const isSame =
    stored.status === "ok" && stored.value.model === model && stored.value.baseUrl === baseUrl;
  return isSame ? stored.value : { jsonMode: null, lastTestedAt: null };
}

export function manageProviders({ state, vault }: Pick<WorkerServices, "state" | "vault">) {
  const saved = async (provider: ProviderType): Promise<ProviderConfig> => {
    const stored = await state.readProvider(provider);
    if (stored.status !== "ok") throw refusal("provider_missing");
    return stored.value;
  };

  return {
    /** Does not make it the active one: that comes after a test. */
    saveProvider: async (fields: ProviderFields): Promise<{ destination: Destination | null }> => {
      const { provider, model, baseUrl } = fields;
      if (!PROVIDERS_IN_BUILD.includes(provider)) throw refusal("not_available");
      if (!providerAddress(provider, baseUrl)) throw refusal("address_refused");
      const before = await state.readProvider(provider);
      const { jsonMode, lastTestedAt } = lastTestOf(before, fields);
      await state.saveProvider({ type: provider, model, baseUrl, jsonMode, lastTestedAt });
      return { destination: publicDestination(await storedDestination(state, provider)) };
    },

    /** The key can go only to the address that is saved for its provider, not to one of a message. */
    saveKey: async ({ id, value, keyMode }: KeyFields): Promise<{ last4: string }> => {
      const provider = PROVIDERS_IN_BUILD.find((type) => id === `provider:${type}`);
      if (!provider) throw refusal("not_available");
      const { origin } = new URL((await saved(provider)).baseUrl);
      await vault.putSecret(id, { value, origin, keyMode });
      return { last4: (await vault.describeSecret(id))?.last4 ?? "" };
    },

    useProvider: async (provider: ProviderType): Promise<void> => {
      await saved(provider);
      await state.updateSettings({ activeProvider: provider });
    },

    recordTest: async (provider: ProviderType, jsonMode: JsonMode): Promise<void> => {
      const stored = await state.readProvider(provider);
      if (stored.status !== "ok") return;
      await state.saveProvider({
        ...stored.value,
        jsonMode,
        lastTestedAt: new Date().toISOString(),
      });
    },
  };
}
