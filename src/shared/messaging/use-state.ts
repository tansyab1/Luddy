/** How a screen shows what the worker has stored, and stays up to date (AC-034d). */
import { useCallback, useEffect, useRef, useState } from "react";
import { type Answer, ask, onStateChanged } from "./client";
import type { MessageType, ResponseData } from "./contracts";
import type { AppError } from "./errors";

type WorkerData<Type extends MessageType> =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; data: ResponseData<Type> }>
  /** `last`: the last good answer, so that a screen can keep the user's work. Null: there was none. */
  | Readonly<{ status: "error"; error: AppError; last: ResponseData<Type> | null }>;

const lastOf = <Type extends MessageType>(state: WorkerData<Type>): ResponseData<Type> | null => {
  if (state.status === "ready") return state.data;
  return state.status === "error" ? state.last : null;
};

/**
 * Asks now, and again after every change that the worker reports. The last answer stays until the
 * next one is there, so nothing flickers. `fields` may be a new object in each render.
 */
export function useWorkerData<Type extends MessageType>(
  type: Type,
  fields: Parameters<typeof ask<Type>>[1],
): WorkerData<Type> & Readonly<{ askAgain: () => void }> {
  const [state, setState] = useState<WorkerData<Type>>({ status: "loading" });
  const lastRequest = useRef(0);
  const key = JSON.stringify(fields);

  const askAgain = useCallback(() => {
    const request = ++lastRequest.current;
    const use = (answer: Answer<Type>) => {
      // A slow answer must not replace a newer one.
      if (request !== lastRequest.current) return;
      setState((before) =>
        answer.ok
          ? { status: "ready", data: answer.data }
          : { status: "error", error: answer.error, last: lastOf(before) },
      );
    };
    void ask(type, JSON.parse(key) as typeof fields).then(use);
  }, [type, key]);

  useEffect(() => {
    askAgain();
    return onStateChanged(askAgain);
  }, [askAgain]);

  return { ...state, askAgain };
}
