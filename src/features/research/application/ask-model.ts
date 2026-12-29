import type { z } from "zod";
import {
  type CallContext,
  contextFor,
  type GenerateRequest,
  type ModelProvider,
  readAnswer,
} from "@/features/providers/domain/provider";
import { AppFailure, type ProviderType } from "@/shared/messaging/errors";
import type { JobContext } from "@/shared/messaging/jobs";

export const notAvailable = () => new AppFailure({ code: "E9", reason: "not_available" });

export type ModelAccess = Readonly<{
  providers: ReadonlyMap<ProviderType, ModelProvider>;
  withKeyOf: (provider: ProviderType) => CallContext["withKey"];
  /** Null: the model has room for more than Luddy ever sends. */
  contextTokensOf: (
    place: Pick<CallContext, "model" | "baseUrl" | "signal"> &
      Readonly<{ providerType: ProviderType }>,
  ) => Promise<number | null>;
}>;

/** Made when the size of the model is known. It fails if the text does not fit. */
type Question<T> = (
  contextTokens: number | null,
) => Readonly<{ request: GenerateRequest; answer: z.ZodType<T> }>;

/** Sends one question to the model, and never a second time. The runner has checked `to` before. */
export const createAskModel =
  ({ providers, withKeyOf, contextTokensOf }: ModelAccess) =>
  <T>(send: JobContext["send"], question: Question<T>): Promise<T> =>
    send(async (signal, to) => {
      const { providerType, model, baseUrl } = to;
      const provider = providerType && providers.get(providerType);
      if (!provider) throw notAvailable();
      const contextTokens = await contextTokensOf({ providerType, model, baseUrl, signal });
      const { request, answer } = question(contextTokens);
      const { text } = await provider.generate(
        request,
        contextFor(to, signal, withKeyOf(providerType)),
      );
      return readAnswer(providerType, text, answer);
    });
export type AskModel = ReturnType<typeof createAskModel>;
