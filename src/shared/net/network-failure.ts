export type NetworkFailureReason =
  /** Nothing was sent. */
  | "address_refused"
  | "origin_mismatch"
  | "invalid_request"
  /** No usable answer came. Chrome reports a refused redirect as a failed connection. */
  | "connection_failed"
  | "redirect_refused"
  | "aborted"
  /** The answer began and could not be read to its end. */
  | "broken_stream"
  | "too_large"
  | "incomplete"
  | "malformed";

/** It has no cause and no address on purpose: both can hold a key, a query or a text. */
export class NetworkFailure extends Error {
  override readonly name = "NetworkFailure";

  constructor(readonly reason: NetworkFailureReason) {
    super(`The request failed: ${reason}`);
  }
}
