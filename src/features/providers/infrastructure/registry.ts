import { HAS_GEMINI } from "@/shared/config/build-parts";
import type { ProviderType } from "@/shared/messaging/errors";
import type { ModelProvider } from "../domain/provider";
import { anthropic } from "./anthropic";
import { compatible } from "./compatible";
import { gemini } from "./gemini";
import { ollama } from "./ollama";
import { openai } from "./openai";
import type { ProviderDeps, ProviderFactory } from "./provider-call";

type Factories = Readonly<Record<ProviderType, ProviderFactory | null>>;

/** Null: not written yet, or not part of this build. */
const FACTORIES: Factories = {
  openai,
  anthropic,
  gemini: HAS_GEMINI ? gemini : null,
  compatible,
  ollama,
};

const written = (factories: Factories) =>
  (Object.entries(factories) as [ProviderType, ProviderFactory | null][]).flatMap(
    ([type, create]) => (create ? [{ type, create }] : []),
  );

/** The providers that this build can use, in the order of the choices on screen. */
export const PROVIDERS_IN_BUILD: readonly ProviderType[] = written(FACTORIES).map(
  ({ type }) => type,
);

/** One adapter for each of them. */
export const createProviders = (
  deps: ProviderDeps,
  factories: Factories = FACTORIES,
): ReadonlyMap<ProviderType, ModelProvider> =>
  new Map(written(factories).map(({ type, create }) => [type, create(deps)]));
