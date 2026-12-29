/** The list of ST1 as data: which providers there are, and what is known about each. */
import { providerSettings as text } from "@/shared/i18n/en/provider-settings";
import type { ProviderEntry, ResponseData } from "@/shared/messaging/contracts";
import type { ProviderType } from "@/shared/messaging/errors";
import { isOnThisComputer } from "../domain/addresses";
import { PROVIDER_FORMS } from "./provider-forms";

export type Settings = ResponseData<"settings.get">;
type SavedEntry = Settings["providers"][number];

export type ProviderRow = Readonly<{
  provider: ProviderType;
  isActive: boolean;
  /** What the row describes: the setup that works, or else the one that was only entered. */
  shown: ProviderEntry;
  /** Null: no test has worked yet, so it cannot be used. */
  saved: SavedEntry | null;
  /** Entered later than the saved one, and not used. */
  newer: ProviderEntry | null;
}>;

/** The active one first. The others keep the order in which every screen names them. */
export function rowsOf({ activeProvider, providers, tried }: Settings): readonly ProviderRow[] {
  const types = Object.keys(PROVIDER_FORMS) as ProviderType[];
  const rows = types.flatMap((provider): ProviderRow[] => {
    const saved = providers.find((entry) => entry.provider === provider) ?? null;
    const newer = tried.find((entry) => entry.provider === provider) ?? null;
    const shown = saved ?? newer;
    const isActive = provider === activeProvider;
    return shown ? [{ provider, isActive, shown, saved, newer: saved && newer }] : [];
  });
  return rows.toSorted((one, other) => Number(other.isActive) - Number(one.isActive));
}

/** Where its text goes, in one to three words. "On this device" only if Luddy is sure. */
export function placeOf({ baseUrl, place }: SavedEntry): string {
  if (place !== "unknown") return text.places[place];
  return isOnThisComputer(baseUrl) ? text.places.unknown : text.places.elsewhere;
}

/** Null: this provider takes no key. */
export function keyWords({ provider, secret }: ProviderEntry): string | null {
  if (!secret) return PROVIDER_FORMS[provider]?.key === "required" ? text.keys.none : null;
  if (secret.status !== "ok") return null;
  return secret.keyMode === "session" ? text.keys.session : text.keys.stored(secret);
}
