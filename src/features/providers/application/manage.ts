/**
 * Saving and choosing providers. What a screen saves is only tried at first: it replaces the setup that
 * works after a successful test, so a mistyped key or a cancelled test breaks nothing. Everything that a screen sends is checked again here.
 */
import type {
  Destination,
  ProviderEntry,
  RequestFrom,
  ResponseData,
} from "@/shared/messaging/contracts";
import { AppFailure, type ProviderType, searchServiceId } from "@/shared/messaging/errors";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { ProviderConfig, ReadResult } from "@/shared/storage/records";
import { providerAddress } from "../domain/addresses";
import { publicDestination } from "../domain/destination";
import type { ReadModelFact } from "../infrastructure/ollama-model-facts";
import { PROVIDERS_IN_BUILD } from "../infrastructure/registry";
import { inSetupTurn } from "./in-turn";
import { savedDestination, storedDestination } from "./stored-destination";

type ProviderFields = Pick<
  RequestFrom<"app", "settings.save-provider">,
  "provider" | "model" | "baseUrl"
>;
type KeyFields = Omit<RequestFrom<"app", "secret.set">, "v" | "type">;
/** What a test was made with, as it was sent. */
export type Tested = Pick<ProviderConfig, "model" | "baseUrl" | "jsonMode"> &
  Readonly<{
    /** Names the entered key. Null: the saved one was used, or none. */
    keyRevision: string | null;
  }>;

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

type SettingsShown = ResponseData<"settings.get">;
/** The saved ones and those of a trial are read in the same way. */
type Keys = Pick<Services["vault"], "describeSecret">;

async function entryOf(config: ProviderConfig, keys: Keys): Promise<ProviderEntry> {
  const { type, model, baseUrl, lastTestedAt } = config;
  const secret = await keys.describeSecret(`provider:${type}`);
  return { provider: type, model, baseUrl, lastTestedAt, secret };
}

/** What a settings page shows. It holds no key, and at most the last four characters of one. */
async function readShown({ state, vault, readModelFact }: Services): Promise<SettingsShown> {
  const settings = await state.readSettings();
  if (settings.status === "unreadable") throw refusal("settings_unreadable");
  const { activeProvider = null, searchSource = "none" } =
    settings.status === "ok" ? settings.value : {};

  const savedEntry = async (type: ProviderType) => {
    const saved = await state.readProvider(type);
    if (saved.status !== "ok") return [];
    const line = publicDestination(await savedDestination({ state, readModelFact }, type));
    return [{ ...(await entryOf(saved.value, vault)), place: line?.icon ?? "unknown" }];
  };
  const triedEntry = async (type: ProviderType) => {
    const trial = await state.readTrial(type);
    return trial.status === "ok" ? [await entryOf(trial.value, vault.trial)] : [];
  };
  const serviceKeys = async (keys: Keys) => {
    const found = searchServiceId.options.map((id) => keys.describeSecret(`search:${id}`));
    return (await Promise.all(found)).filter((secret) => secret !== null);
  };
  const [providers, tried, searchSecrets, triedSearchSecrets] = await Promise.all([
    Promise.all(PROVIDERS_IN_BUILD.map(savedEntry)),
    Promise.all(PROVIDERS_IN_BUILD.map(triedEntry)),
    serviceKeys(vault),
    serviceKeys(vault.trial),
  ]);
  const isInBuild = activeProvider !== null && PROVIDERS_IN_BUILD.includes(activeProvider);
  return {
    activeProvider: isInBuild ? activeProvider : null,
    searchSource,
    providers: providers.flat(),
    tried: tried.flat(),
    searchSecrets,
    triedSearchSecrets,
  };
}

/** Only one of this build, whatever a screen asks for. */
const providerOf = (id: KeyFields["id"]): ProviderType => {
  const provider = PROVIDERS_IN_BUILD.find((type) => id === `provider:${type}`);
  if (!provider) throw refusal("not_available");
  return provider;
};

/** What a form changes. All of it is only tried. */
const trialPart = ({ state, vault, readModelFact }: Services) => ({
  /** For the next test. */
  saveProvider: async (fields: ProviderFields): Promise<{ destination: Destination | null }> => {
    const { provider, model, baseUrl } = fields;
    if (!PROVIDERS_IN_BUILD.includes(provider)) throw refusal("not_available");
    if (!providerAddress(provider, baseUrl)) throw refusal("address_refused");
    await inSetupTurn(async () => {
      // A key goes nowhere but to the origin that it was entered for.
      await vault.trial.keepOnlyFor(`provider:${provider}`, new URL(baseUrl).origin);
      const before = await state.readProvider(provider);
      const { jsonMode, lastTestedAt } = lastTestOf(before, fields);
      await state.saveTrial({ type: provider, model, baseUrl, jsonMode, lastTestedAt });
    });
    // Outside, because it can ask Ollama.
    const destination = await storedDestination({ state, readModelFact }, provider);
    return { destination: publicDestination(destination) };
  },

  /**
   * For the next test. `baseUrl` is the address that the user saw beside the key. If another page
   * has changed it meanwhile, the key is refused, and never bound to that other address.
   */
  saveKey: ({ id, value, keyMode, baseUrl }: KeyFields): Promise<{ last4: string }> =>
    inSetupTurn(async () => {
      const tried = await readTried(state, providerOf(id));
      if (!tried) throw refusal("provider_missing");
      if (tried.baseUrl !== baseUrl) throw refusal("address_changed");
      // So that the settings show that there is something to test, or to remove.
      await state.saveTrial(tried);
      await vault.trial.putSecret(id, { value, origin: new URL(baseUrl).origin, keyMode });
      return { last4: (await vault.trial.describeSecret(id))?.last4 ?? "" };
    }),
});

export const manageProviders = (services: Services) => ({
  ...trialPart(services),
  readSettings: () => readShown(services),

  useProvider: (provider: ProviderType): Promise<void> =>
    inSetupTurn(async () => {
      const stored = await services.state.readProvider(provider);
      if (stored.status !== "ok") throw refusal("provider_missing");
      await services.state.changeSettings((now) => {
        // Its own search is another company's, so the user has to agree to that one (R-014).
        const isNewSearch = now.searchSource === "native" && now.activeProvider !== provider;
        return {
          ...now,
          activeProvider: provider,
          ...(isNewSearch && { searchNoticeAcceptedFor: null }),
        };
      });
    }),

  /**
   * After a test that worked. What was tested becomes the saved provider and key, together. If a
   * page has entered something else meanwhile, that is untested, and nothing changes.
   */
  recordTest: async (provider: ProviderType, tested: Tested): Promise<void> => {
    const { model, baseUrl, jsonMode, keyRevision } = tested;
    const lastTestedAt = new Date().toISOString();
    const config = { type: provider, model, baseUrl, jsonMode, lastTestedAt };
    const key = { origin: new URL(baseUrl).origin, revision: keyRevision };
    const change = services.state.replaceProvider(config);
    const isKept = await inSetupTurn(() =>
      services.vault.keepTrial(`provider:${provider}`, key, change),
    );
    if (!isKept) throw refusal("trial_changed");
  },
});
