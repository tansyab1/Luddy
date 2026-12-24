/** The destination of the stored settings. Screens and jobs both take it from here (FR-20). */
import {
  SERVICE_DESCRIPTIONS,
  serviceTestDestinationId,
} from "@/features/research/domain/search-service";
import type { SecretId } from "@/shared/messaging/contracts";
import { PROVIDER_TYPES, type ProviderType } from "@/shared/messaging/errors";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { DestinationOf, JobDestination } from "@/shared/messaging/jobs";
import { allowedAddress, isLoopback } from "@/shared/net/address-rules";
import { describeDestination, type DestinationLine, type ModelFact } from "../domain/destination";
import type { ReadModelFact } from "../infrastructure/ollama-model-facts";
import { PROVIDERS_IN_BUILD } from "../infrastructure/registry";

type State = Pick<WorkerServices["state"], "readSettings" | "readProvider" | "readTrial">;
type Sources = Readonly<{
  state: State;
  /** Asks Ollama now. A line about "on this device" never comes from something that was stored. */
  readModelFact: ReadModelFact;
}>;
type Keys = Pick<WorkerServices["vault"], "describeSecret">;
type Services = Sources & Readonly<{ vault: Keys & Readonly<{ trial: Keys }> }>;

type Found = Readonly<{
  provider: ProviderType | null;
  model: string;
  baseUrl: string;
  jsonMode: JobDestination["jsonMode"];
  modelFact: ModelFact;
  line: DestinationLine;
}>;

/**
 * `target`: a provider that is being tested, as it was last entered. Without one, the active provider
 * counts, as it was last tested.
 */
async function find(sources: Sources, target?: ProviderType, isTrialUsed = true): Promise<Found> {
  const { state, readModelFact } = sources;
  const stored = await state.readSettings();
  const settings = stored.status === "ok" ? stored.value : null;
  const provider = target ?? settings?.activeProvider ?? null;
  const trial = target && isTrialUsed ? await state.readTrial(target) : null;
  const saved = provider && trial?.status !== "ok" ? await state.readProvider(provider) : null;
  const read = saved ?? trial;
  const config = read?.status === "ok" ? read.value : null;
  const { model = "", baseUrl = "", jsonMode = null } = config ?? {};
  const modelFact =
    provider === "ollama" && config ? await readModelFact({ model, baseUrl }) : "unknown";
  const line = await describeDestination({
    provider,
    model,
    baseUrl,
    searchSource: settings?.searchSource ?? "none",
    modelFact,
    build: { providers: PROVIDERS_IN_BUILD, searchServices: SERVICE_DESCRIPTIONS },
  });
  return { provider, model, baseUrl, jsonMode, modelFact, line };
}

/** Of the active provider, or of `target`, which may not be active yet. */
export const storedDestination = async (
  sources: Sources,
  target?: ProviderType,
): Promise<DestinationLine> => (await find(sources, target)).line;

/** Of the active provider, with the place itself. Null: nothing can be sent. */
export async function activeDestination(sources: Sources) {
  const { provider, model, baseUrl, line } = await find(sources);
  const place = provider && line.isReady ? { providerType: provider, model, baseUrl } : null;
  return { line, place };
}

/** Of a provider as it was last tested, active or not. */
export const savedDestination = async (
  sources: Sources,
  provider: ProviderType,
): Promise<DestinationLine> => (await find(sources, provider, false)).line;

export const isProvider = (target: string): target is ProviderType =>
  PROVIDER_TYPES.some((type) => type === target);

/** Whether a test uses a newly entered key. One that cannot be used counts as none. */
export const hasTriedKey = async (
  vault: Readonly<{ trial: Keys }>,
  id: SecretId,
): Promise<boolean> => (await vault.trial.describeSecret(id))?.status === "ok";

/** For the test of a search service's key. There is nothing to choose, so its place never changes. */
async function serviceDestination({ state, vault }: Services, target: string) {
  const service = SERVICE_DESCRIPTIONS.find(({ id }) => id === target);
  if (!service) return null;
  const id = `search:${service.id}` as const;
  const isTried = await hasTriedKey(vault, id);
  const secret = await (isTried ? vault.trial : vault).describeSecret(id);
  const settings = await state.readSettings();
  return {
    destinationId: serviceTestDestinationId(service.id),
    providerType: null,
    model: "",
    baseUrl: service.origin,
    isLoopback: false,
    hasKey: secret?.status === "ok",
    modelFact: "unknown",
    jsonMode: null,
    searchSource: settings.status === "ok" ? settings.value.searchSource : "none",
  } as const;
}

export const jobDestination =
  (services: Services): DestinationOf =>
  async ({ request }) => {
    const target = request.kind === "test" ? request.target : undefined;
    if (target !== undefined && !isProvider(target)) return serviceDestination(services, target);
    const { provider, model, baseUrl, jsonMode, modelFact, line } = await find(services, target);
    const address = allowedAddress(baseUrl);
    if (!provider || !line.isReady || !address) return null;
    const id = `provider:${provider}` as const;
    const isTried = target !== undefined && (await hasTriedKey(services.vault, id));
    const secret = await (isTried ? services.vault.trial : services.vault).describeSecret(id);
    return {
      destinationId: line.destinationId,
      providerType: provider,
      model,
      baseUrl,
      isLoopback: isLoopback(address),
      hasKey: secret?.status === "ok",
      modelFact,
      jsonMode,
      searchSource: line.search.source,
    };
  };
