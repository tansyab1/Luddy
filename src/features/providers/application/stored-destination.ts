/** The destination of the stored settings. Screens and jobs both take it from here (FR-20). */
import { PROVIDER_TYPES, type ProviderType } from "@/shared/messaging/errors";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { DestinationOf } from "@/shared/messaging/jobs";
import { allowedAddress, isLoopback } from "@/shared/net/address-rules";
import { describeDestination, type DestinationLine, ollamaModelFact } from "../domain/destination";
import { PROVIDERS_IN_BUILD } from "../infrastructure/registry";

type State = Pick<WorkerServices["state"], "readSettings" | "readProvider">;
type Services = Readonly<{ state: State; vault: Pick<WorkerServices["vault"], "describeSecret"> }>;

type Found = Readonly<{
  provider: ProviderType | null;
  model: string;
  baseUrl: string;
  line: DestinationLine;
}>;

/** `target`: a provider that is being tested. Without one, the active provider counts. */
async function find(state: State, target?: ProviderType): Promise<Found> {
  const stored = await state.readSettings();
  const settings = stored.status === "ok" ? stored.value : null;
  const provider = target ?? settings?.activeProvider ?? null;
  const read = provider ? await state.readProvider(provider) : null;
  const { model = "", baseUrl = "" } = read?.status === "ok" ? read.value : {};
  const line = await describeDestination({
    provider,
    model,
    baseUrl,
    searchSource: settings?.searchSource ?? "none",
    // The Ollama task asks Ollama for its list. Until then only a cloud tag says something, and no
    // model is called "on this device".
    modelFact: provider === "ollama" ? ollamaModelFact(model, null) : "unknown",
    // The search task adds the descriptions of the services.
    build: { providers: PROVIDERS_IN_BUILD, searchServices: [] },
  });
  return { provider, model, baseUrl, line };
}

/** Of the active provider, or of `target`, which may not be active yet. */
export const storedDestination = async (
  state: State,
  target?: ProviderType,
): Promise<DestinationLine> => (await find(state, target)).line;

const isProvider = (target: string): target is ProviderType =>
  PROVIDER_TYPES.some((type) => type === target);

export const jobDestination =
  ({ state, vault }: Services): DestinationOf =>
  async ({ request }) => {
    const target = request.kind === "test" ? request.target : undefined;
    if (target !== undefined && !isProvider(target)) return null;
    const { provider, model, baseUrl, line } = await find(state, target);
    const address = allowedAddress(baseUrl);
    if (!provider || !line.isReady || !address) return null;
    const secret = await vault.describeSecret(`provider:${provider}`);
    return {
      destinationId: line.destinationId,
      providerType: provider,
      model,
      baseUrl,
      isLoopback: isLoopback(address),
      hasKey: secret?.status === "ok",
    };
  };
