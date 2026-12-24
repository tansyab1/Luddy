/**
 * Removing a provider, or only what was tried of it (R-025). The steps are in an order in which a
 * failure leaves the provider in the list, so that the user sees it and can repeat the removal. The
 * key goes first.
 */
import type { RequestFrom, SecretId } from "@/shared/messaging/contracts";
import { PROVIDER_TYPES, type ProviderType } from "@/shared/messaging/errors";
import type { WorkerServices } from "@/shared/messaging/gate";
import { inSetupTurn } from "./in-turn";

type Services = Pick<WorkerServices, "state" | "vault"> &
  Readonly<{ removeAccess: (origin: string) => Promise<void> }>;
type Removal = Pick<RequestFrom<"app", "settings.remove-provider">, "provider" | "onlyTried">;
type Slot = "saved" | "tried";
type Place = Readonly<{ provider: ProviderType; slot: Slot; origin: string }>;

/** Every address that is configured or tried. */
async function readPlaces(state: Services["state"]): Promise<readonly Place[]> {
  const read = async (provider: ProviderType, slot: Slot) => {
    const stored = await (slot === "saved" ? state.readProvider : state.readTrial)(provider);
    if (stored.status !== "ok") return [];
    return [{ provider, slot, origin: new URL(stored.value.baseUrl).origin }];
  };
  const places = await Promise.all(
    PROVIDER_TYPES.flatMap((provider) => [read(provider, "saved"), read(provider, "tried")]),
  );
  return places.flat();
}

export function removeProviders({ state, vault, removeAccess }: Services) {
  const remove = async ({ provider, onlyTried }: Removal): Promise<void> => {
    const id = `provider:${provider}` as const;
    await (onlyTried ? vault.trial : vault).deleteSecret(id);

    const places = await readPlaces(state);
    const isRemoved = (place: Place) =>
      place.provider === provider && (!onlyTried || place.slot === "tried");
    const kept = places.filter((place) => !isRemoved(place)).map(({ origin }) => origin);
    const origins = new Set(places.filter(isRemoved).map(({ origin }) => origin));
    for (const origin of origins) {
      if (!kept.includes(origin)) await removeAccess(origin);
    }

    await (onlyTried ? state.deleteTrial : state.deleteProvider)(provider);
  };
  return {
    /** In turn: a key that is saved between the steps would stay behind, and nobody would see it. */
    removeProvider: (removal: Removal): Promise<void> => inSetupTurn(() => remove(removal)),

    /** Both the saved key and one that is tried: a leftover must not come into use unseen. */
    deleteKey: (id: SecretId): Promise<void> => inSetupTurn(() => vault.deleteSecret(id)),
  };
}
