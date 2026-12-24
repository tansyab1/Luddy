import { useCallback, useEffect, useRef, useState } from "react";
import { ask } from "@/shared/messaging/client";
import type { ResponseData } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { originOf } from "./connect-values";

export type ListedModels = ResponseData<"settings.list-models">["models"];
export type ModelList =
  | Readonly<{ status: "idle" | "loading" }>
  | Readonly<{ status: "ready"; models: ListedModels }>
  | Readonly<{ status: "failed"; error: AppError; baseUrl: string }>;

const IDLE: ModelList = { status: "idle" };
const NO_ACCESS = { code: "E13", reason: "no_access", provider: "ollama" } as const;

async function read(baseUrl: string, access: Promise<boolean>): Promise<ModelList> {
  if (!(await access.catch(() => false))) return { status: "failed", error: NO_ACCESS, baseUrl };
  const answer = await ask("settings.list-models", { baseUrl });
  return answer.ok
    ? { status: "ready", models: answer.data.models }
    : { status: "failed", error: answer.error, baseUrl };
}

/** The models of the Ollama at one address. Another address ends it, and a late answer is ignored. */
export function useModelList() {
  const [list, setList] = useState<ModelList>(IDLE);
  const run = useRef(0);

  const clear = useCallback(() => {
    run.current += 1;
    setList(IDLE);
  }, []);
  /** `access` is Chrome's answer to a request that the click itself has made. */
  const load = useCallback((baseUrl: string, access: Promise<boolean>) => {
    const current = ++run.current;
    setList({ status: "loading" });
    void read(baseUrl, access).then((next) => {
      if (run.current === current) setList(next);
    });
  }, []);
  /** Without a question to the user: only if Chrome has given access before. */
  const loadIfAllowed = useCallback(
    async (baseUrl: string) => {
      const current = run.current;
      const origins = [`${originOf(baseUrl)}/*`];
      const isAllowed = await chrome.permissions.contains({ origins }).catch(() => false);
      if (isAllowed && run.current === current) load(baseUrl, Promise.resolve(true));
    },
    [load],
  );
  useEffect(
    () => () => {
      run.current += 1;
    },
    [],
  );
  return { list, clear, load, loadIfAllowed };
}
