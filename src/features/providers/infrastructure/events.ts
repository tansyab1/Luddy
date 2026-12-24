import type { GuardedResponse } from "@/shared/net/guarded-fetch";
import { NetworkFailure } from "@/shared/net/network-failure";
import { readSse } from "@/shared/net/streams";

/** Not JSON, but the sign for the end that some providers send. */
const DONE = "[DONE]";

function parseEvent(data: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    // The error quotes the text.
    throw new NetworkFailure("malformed");
  }
}

/**
 * The server-sent events of an answer as data. The adapter returns when it has seen the event that
 * ends the answer. If the stream ends before that, this fails with `incomplete`.
 */
export async function* readEvents(response: GuardedResponse): AsyncGenerator<unknown, never> {
  for await (const { data } of readSse(response.chunks(), ({ data }) => data === DONE)) {
    if (data !== DONE) yield parseEvent(data);
  }
  throw new NetworkFailure("incomplete");
}
