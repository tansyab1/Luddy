/**
 * The only way out of Luddy (SR-9). A request goes to the origin that the user was shown, or it does
 * not go at all. It carries no cookie and no referrer, and it is never repeated.
 */
import { PROVIDER_RESPONSE_MAX_BYTES } from "@/shared/config/limits";
import { allowedAddress } from "./address-rules";
import { NetworkFailure } from "./network-failure";
import { decodeText } from "./streams";

export type GuardedRequest = Readonly<{
  url: string;
  /** The origin of the destination that the user was shown. */
  origin: string;
  method: "GET" | "POST";
  headers: Readonly<Record<string, string>>;
  body?: string;
  /** Always needed: every request must be able to end by cancel or by a time limit. */
  signal: AbortSignal;
}>;

export type GuardedResponse = Readonly<{
  status: number;
  contentType: string;
  /** The body as it arrives. It can be read once. Stopping early closes the connection. */
  chunks: () => AsyncGenerator<Uint8Array, void>;
  text: () => Promise<string>;
}>;

export type Transport = (url: string, init: RequestInit) => Promise<Response>;

const REFUSE_EXTRAS = {
  redirect: "error",
  credentials: "omit",
  referrerPolicy: "no-referrer",
  cache: "no-store",
} as const satisfies RequestInit;

function checkedUrl({ url, origin }: GuardedRequest): string {
  const address = allowedAddress(url);
  if (!address) throw new NetworkFailure("address_refused");
  if (address.origin !== origin) throw new NetworkFailure("origin_mismatch");
  return address.href;
}

function checkedHeaders({ headers }: GuardedRequest): Headers {
  try {
    return new Headers(headers);
  } catch {
    // The error of `Headers` quotes the value, which can be a key.
    throw new NetworkFailure("invalid_request");
  }
}

const isRedirect = ({ redirected, status }: Response) =>
  redirected || (status >= 300 && status < 400);

async function* readBody({ body }: Response, signal: AbortSignal) {
  if (!body) return;
  const reader = body.getReader();
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read().catch(() => {
        throw new NetworkFailure(signal.aborted ? "aborted" : "broken_stream");
      });
      if (done) return;
      // Counted here, because a compressed answer is larger than its `content-length`.
      size += value.byteLength;
      if (size > PROVIDER_RESPONSE_MAX_BYTES) throw new NetworkFailure("too_large");
      yield value;
    }
  } finally {
    // Also after a failure or an early stop. A stream that is already closed or broken ignores it.
    reader.cancel().catch(() => undefined);
  }
}

async function readText(chunks: AsyncIterable<Uint8Array>): Promise<string> {
  let text = "";
  for await (const part of decodeText(chunks)) text += part;
  return text;
}

/** Tests can pass their own `transport`. It gets a request that has passed every check. */
export function createGuardedFetch(transport: Transport = (url, init) => fetch(url, init)) {
  /** Fails with `NetworkFailure` only. An error status is an answer, not a failure. */
  return async (request: GuardedRequest): Promise<GuardedResponse> => {
    const { method, body, signal } = request;
    const url = checkedUrl(request);
    const headers = checkedHeaders(request);
    const init = { method, headers, signal, ...(body !== undefined && { body }), ...REFUSE_EXTRAS };
    const response = await transport(url, init).catch(() => {
      throw new NetworkFailure(signal.aborted ? "aborted" : "connection_failed");
    });
    const announced = Number(response.headers.get("content-length"));
    const isTooLarge = announced > PROVIDER_RESPONSE_MAX_BYTES;
    if (isTooLarge || isRedirect(response)) {
      response.body?.cancel().catch(() => undefined);
      throw new NetworkFailure(isTooLarge ? "too_large" : "redirect_refused");
    }
    const chunks = () => readBody(response, signal);
    return {
      status: response.status,
      contentType: response.headers.get("content-type") ?? "",
      chunks,
      text: () => readText(chunks()),
    };
  };
}

export type GuardedFetch = ReturnType<typeof createGuardedFetch>;
