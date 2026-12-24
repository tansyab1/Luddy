import { LOCAL_CONTEXT_TOKENS } from "@/shared/config/limits";
import { parseAddress } from "@/shared/lib/address";
import type { ProviderType } from "@/shared/messaging/errors";
import { isLoopback } from "@/shared/net/address-rules";
import type { CallContext } from "../domain/provider";

type Place = Pick<CallContext, "model" | "baseUrl" | "signal"> &
  Readonly<{ providerType: ProviderType }>;
type AskOllama = (
  context: Pick<CallContext, "model" | "baseUrl" | "signal" | "withKey">,
) => Promise<number>;

const noKey = () => Promise.reject(new Error("Ollama gets no key"));

/**
 * How many tokens a model may get at once. Null: the model has room for more than Luddy ever sends.
 * Another server on this computer does not say it, so Luddy assumes a size and tells the user (RS-04).
 */
export const createContextSize =
  (askOllama: AskOllama) =>
  async ({ providerType, model, baseUrl, signal }: Place): Promise<number | null> => {
    if (providerType === "ollama") return askOllama({ model, baseUrl, signal, withKey: noKey });
    const address = providerType === "compatible" ? parseAddress(baseUrl) : null;
    return address && isLoopback(address) ? LOCAL_CONTEXT_TOKENS : null;
  };
