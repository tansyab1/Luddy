/**
 * Saving and choosing providers. What a screen saves is only tried at first: it replaces the setup that
 * works after a successful test, so a mistyped key or a cancelled test breaks nothing. Everything that a screen sends is checked again here.
 */
import type { Destination, RequestFrom } from "@/shared/messaging/contracts";
import { AppFailure, type ProviderType } from "@/shared/messaging/errors";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { ProviderConfig, ReadResult } from "@/shared/storage/records";
import { providerAddress } from "../domain/addresses";
import { publicDestination } from "../domain/destination";
import type { ReadModelFact } from "../infrastructure/ollama-model-facts";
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

type Services = Pick<WorkerServices, "state" | "vault"> &
  Readonly<{ readModelFact: ReadModelFact }>;

/** What the next test tries: the last thing that was entered, or else what works. */
async function readTried(state: Services["state"], provider: ProviderType) {
  const trial = await state.readTrial(provider);
  if (trial.status === "ok") return trial.value;
  const saved = await state.readProvider(provider);
  return saved.status === "ok" ? saved.value : null;
}

export function manageProviders({ state, vault, readModelFact }: Services) {
  return {
    /** For the next test. */
    saveProvider: async (fields: ProviderFields): Promise<{ destination: Destination | null }> => {
      const { provider, model, baseUrl } = fields;
      if (!PROVIDERS_IN_BUILD.includes(provider)) throw refusal("not_available");
      if (!providerAddress(provider, baseUrl)) throw refusal("address_refused");
      const before = await state.readProvider(provider);
      const { jsonMode, lastTestedAt } = lastTestOf(before, fields);
      await state.saveTrial({ type: provider, model, baseUrl, jsonMode, lastTestedAt });
      return {
        destination: publicDestination(await storedDestination({ state, readModelFact }, provider)),
      };
    },

    /**
     * For the next test. The key can go only to the address that is saved with it, not to one of a
     * message.
     */
    saveKey: async ({ id, value, keyMode }: KeyFields): Promise<{ last4: string }> => {
      const provider = PROVIDERS_IN_BUILD.find((type) => id === `provider:${type}`);
      if (!provider) throw refusal("not_available");
      const tried = await readTried(state, provider);
      if (!tried) throw refusal("provider_missing");
      const { origin } = new URL(tried.baseUrl);
      await vault.trial.putSecret(id, { value, origin, keyMode });
      return { last4: (await vault.trial.describeSecret(id))?.last4 ?? "" };
    },

    useProvider: async (provider: ProviderType): Promise<void> => {
      const stored = await state.readProvider(provider);
      if (stored.status !== "ok") throw refusal("provider_missing");
      await state.updateSettings({ activeProvider: provider });
    },

    /** After a test that worked. What was tried becomes the saved provider and key, together. */
    recordTest: async (provider: ProviderType, jsonMode: JsonMode): Promise<void> => {
      const tried = await readTried(state, provider);
      if (!tried) return;
      const config = { ...tried, jsonMode, lastTestedAt: new Date().toISOString() };
      await vault.keepTrial(`provider:${provider}`, state.replaceProvider(config));
    },
  };
}
