/**
 * Whether a server on this computer is Ollama (RS-01). Reached through its copy of OpenAI's
 * interface, Ollama would not say which of its models run in the cloud. The two questions hold no
 * key and no text. Anything but two clear signs means no: other servers copy parts of Ollama, but
 * not the text at its root. `/api/version` is no sign, because KoboldCpp has it too.
 */
import { z } from "zod";
import { timeLimit } from "@/shared/config/time-limits";
import type { GuardedFetch } from "@/shared/net/guarded-fetch";
import { NetworkFailure } from "@/shared/net/network-failure";

const ROOT_TEXT = "Ollama is running";
const modelList = z.object({ models: z.array(z.unknown()) });

function hasModelList(text: string): boolean {
  try {
    return modelList.safeParse(JSON.parse(text)).success;
  } catch {
    return false;
  }
}

export async function isOllama(
  fetch: GuardedFetch,
  origin: string,
  signal: AbortSignal,
): Promise<boolean> {
  /** The text of a good answer. Null: another answer, a late one or none. */
  const ask = async (path: string): Promise<string | null> => {
    const limit = AbortSignal.timeout(timeLimit("LOCAL_CHECK_TIMEOUT_MS"));
    try {
      const response = await fetch({
        url: `${origin}${path}`,
        origin,
        method: "GET",
        headers: {},
        signal: AbortSignal.any([signal, limit]),
      });
      return response.status === 200 ? await response.text() : null;
    } catch {
      // The job itself was stopped. That is not an answer of the server.
      if (signal.aborted) throw new NetworkFailure("aborted");
      return null;
    }
  };
  if ((await ask("/"))?.trim() !== ROOT_TEXT) return false;
  return hasModelList((await ask("/api/tags")) ?? "");
}
