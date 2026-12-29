/** The pages of the app page. They are part of the address after `#`, so Back and reload work. */
import type { PublicState } from "@/shared/messaging/contracts";
import type { ProviderType } from "@/shared/messaging/errors";

/** OB1 to OB4, in order. */
export const STEP_ROUTES = ["consent", "mode", "connect", "finish"] as const;
/** ST1 to ST5, in order. */
export const SETTINGS_ROUTES = ["providers", "search", "voice", "appearance", "data"] as const;

export type StepName = (typeof STEP_ROUTES)[number];
export type SettingsName = (typeof SETTINGS_ROUTES)[number];
export type RouteName = StepName | SettingsName;
/** `provider`: open the settings of this one. */
export type Route = Readonly<{ name: RouteName; provider?: ProviderType }>;

const NAMES: readonly string[] = [...STEP_ROUTES, ...SETTINGS_ROUTES];
/** Written here, because the list in `errors.ts` would bring all schemas into the page. */
const PROVIDERS: Readonly<Record<ProviderType, true>> = {
  openai: true,
  anthropic: true,
  gemini: true,
  compatible: true,
  ollama: true,
};

const isName = (name: string): name is RouteName => NAMES.includes(name);
const isProvider = (name: string): name is ProviderType => Object.hasOwn(PROVIDERS, name);

export const isStep = (name: RouteName): name is StepName =>
  STEP_ROUTES.some((step) => step === name);

export const hrefOf = (name: RouteName, provider?: ProviderType): string =>
  provider ? `#/${name}/${provider}` : `#/${name}`;

/** Null: there is no such page. */
export function readRoute(hash: string): Route | null {
  const [start, name = "", detail, ...rest] = hash.split("/");
  if (start !== "#" || !isName(name) || rest.length > 0) return null;
  if (detail === undefined) return { name };
  return name === "providers" && isProvider(detail) ? { name, provider: detail } : null;
}

/** The first step that is not finished, or the settings. */
export function firstRoute({
  consent,
  mode,
  destination,
}: Pick<PublicState, "consent" | "mode" | "destination">): RouteName {
  if (consent !== "given") return "consent";
  if (!mode) return "mode";
  return destination ? "providers" : "connect";
}
