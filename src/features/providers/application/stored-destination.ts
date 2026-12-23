/** The destination of the stored settings. Screens and jobs both take it from here (FR-20). */
import { PROVIDER_TYPES, type ProviderType } from "@/shared/messaging/errors";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { DestinationOf } from "@/shared/messaging/jobs";
import { allowedAddress, isLoopback } from "@/shared/net/address-rules";
import { describeDestination, type DestinationLine } from "../domain/destination";
import { PROVIDERS_IN_BUILD } from "../infrastructure/registry";

type State = Pick<WorkerServices["state"], "readSettings" | "readProvider">;

type Found = Readonly<{
  provider: ProviderType | null;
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
    // The Ollama task asks Ollama for it. Until then nothing is called "on this device".
    modelFact: "unknown",
    // The search task adds the descriptions of the services.
    build: { providers: PROVIDERS_IN_BUILD, searchServices: [] },
  });
  return { provider, baseUrl, line };
}

export const storedDestination = async (state: State): Promise<DestinationLine> =>
  (await find(state)).line;

const isProvider = (target: string): target is ProviderType =>
  PROVIDER_TYPES.some((type) => type === target);

export const jobDestination =
  (state: State): DestinationOf =>
  async ({ request }) => {
    const target = request.kind === "test" ? request.target : undefined;
    if (target !== undefined && !isProvider(target)) return null;
    const { provider, baseUrl, line } = await find(state, target);
    const address = allowedAddress(baseUrl);
    if (!line.isReady || !address) return null;
    return {
      destinationId: line.destinationId,
      providerType: provider,
      isLoopback: isLoopback(address),
    };
  };
