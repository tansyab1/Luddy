/** What the connect form holds, and what is missing or wrong in it. */
import { parseAddress } from "@/shared/lib/address";
import { providers } from "@/shared/i18n/en/providers";
import type { ProviderEntry, ResponseData, SecretInfo } from "@/shared/messaging/contracts";
import type { ProviderType } from "@/shared/messaging/errors";
import { addressProblem } from "../domain/addresses";
import { PROVIDER_FORMS, type ProviderForm } from "./provider-forms";

const text = providers.connect;

export type ProviderValues = {
  baseUrl: string;
  key: string;
  model: string;
  keyMode: SecretInfo["keyMode"];
};
/** All providers in one form, so that each keeps what was typed for it. */
export type ConnectValues = Record<ProviderType, ProviderValues>;
export type FieldName = "baseUrl" | "key" | "model";

const startOf = (type: ProviderType): ProviderValues => ({
  baseUrl: PROVIDER_FORMS[type]?.address.start ?? "",
  key: "",
  model: PROVIDER_FORMS[type]?.suggestedModel ?? "",
  keyMode: "stored",
});
export const startValues = (): ConnectValues => ({
  openai: startOf("openai"),
  anthropic: startOf("anthropic"),
  gemini: startOf("gemini"),
  compatible: startOf("compatible"),
  ollama: startOf("ollama"),
});

/** The key that the next test uses if none is entered. */
export type KnownKey = Readonly<{
  last4: string;
  /** It goes nowhere else. */
  origin: string;
  /** It was entered, and no test with it has worked. */
  isTried: boolean;
  /** Another key is saved that works. */
  hasOther: boolean;
}>;

type Settings = ResponseData<"settings.get">;

const of = (provider: ProviderType, entries: readonly ProviderEntry[] = []) =>
  entries.find((entry) => entry.provider === provider);
export const originOf = (address: string) => parseAddress(address.trim())?.origin;

export function knownKeyOf(provider: ProviderType, settings: Settings | null): KnownKey | null {
  const [tried, saved] = [of(provider, settings?.tried), of(provider, settings?.providers)];
  const isTried = tried?.secret?.status === "ok";
  const entry = isTried ? tried : saved;
  const origin = originOf(entry?.baseUrl ?? "");
  if (entry?.secret?.status !== "ok" || !origin) return null;
  const hasOther = isTried && saved?.secret?.status === "ok";
  return { last4: entry.secret.last4, origin, isTried, hasOther };
}

/** What was entered last, also before a reload. A key is never among it. */
export function lastValuesOf(
  provider: ProviderType,
  settings: Settings,
): Omit<ProviderValues, "key"> | null {
  const [tried, saved] = [of(provider, settings.tried), of(provider, settings.providers)];
  const entry = tried ?? saved;
  if (!entry) return null;
  const keyMode = (tried?.secret ?? saved?.secret)?.keyMode ?? "stored";
  return { baseUrl: entry.baseUrl, model: entry.model, keyMode };
}

export const trimmed = ({ baseUrl, key, model, keyMode }: ProviderValues): ProviderValues => ({
  baseUrl: baseUrl.trim(),
  key: key.trim(),
  model: model.trim(),
  keyMode,
});

export type Problem = readonly [FieldName, string];

export function addressProblemOf(baseUrl: string): Problem | null {
  const problem = addressProblem(baseUrl.trim());
  return problem ? ["baseUrl", text.addressProblems[problem]] : null;
}

function keyProblem(
  { key, baseUrl }: ProviderValues,
  form: ProviderForm,
  known: KnownKey | null,
): Problem | null {
  if (form.key === "none" || key !== "") return null;
  if (known) return known.origin === originOf(baseUrl) ? null : ["key", text.keyElsewhere];
  return form.key === "required" ? ["key", text.keyMissing] : null;
}

/** Everything that keeps a test from starting, in the order of the fields. */
export function problemsOf(
  values: ProviderValues,
  form: ProviderForm,
  known: KnownKey | null,
): readonly Problem[] {
  const isOwn = form.address.kind === "own";
  const address = isOwn ? addressProblemOf(values.baseUrl) : null;
  const missing = form.hasModelList ? text.chooseModel : text.modelMissing;
  const model: Problem | null = values.model === "" ? ["model", missing] : null;
  // The address decides which key is meant, so it must be right first.
  const key = address ? null : keyProblem(values, form, known);
  const inOrder = isOwn ? [address, model, key] : [key, model];
  return inOrder.filter((problem) => problem !== null);
}
