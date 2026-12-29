/**
 * How a screen or page script asks the worker. Types only are imported: the trigger script must stay
 * small, and the worker has checked every answer against the contract.
 */
import type { MessageType, RequestFrom, ResponseData, Sender } from "./contracts";
import type { AppError } from "./errors";

export type Answer<Type extends MessageType> =
  | Readonly<{ v: 1; ok: true; data: ResponseData<Type> }>
  | Readonly<{ v: 1; ok: false; error: AppError }>;

type Fields<Request> = Request extends unknown ? Omit<Request, "v" | "type"> : never;
/** The worker decides by the real sender, so this takes what any of them may send. */
type FieldsOf<Type extends MessageType> = {
  [From in Sender]: Fields<RequestFrom<From, Type>>;
}[Sender];

const NO_ANSWER = { v: 1, ok: false, error: { code: "E9", reason: "worker_unavailable" } } as const;

/** Never throws. A worker that cannot be reached, for example after an update, is an error answer. */
export async function ask<Type extends MessageType>(
  type: Type,
  fields: FieldsOf<Type>,
): Promise<Answer<Type>> {
  try {
    const answer: Answer<Type> | undefined = await chrome.runtime.sendMessage({
      v: 1,
      type,
      ...fields,
    });
    return answer ?? NO_ANSWER;
  } catch {
    return NO_ANSWER;
  }
}

const isSignal = (message: unknown) =>
  typeof message === "object" &&
  message !== null &&
  "type" in message &&
  message.type === "state.changed";

/** Calls `listener` after each change of what the worker stores. Returns how to stop it. */
export function onStateChanged(listener: () => void): () => void {
  const receive = (message: unknown): void => {
    if (isSignal(message)) listener();
  };
  chrome.runtime.onMessage.addListener(receive);
  return () => chrome.runtime.onMessage.removeListener(receive);
}
