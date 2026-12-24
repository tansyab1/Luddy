import { useState } from "react";
import { ask } from "@/shared/messaging/client";
import type { ProviderType } from "@/shared/messaging/errors";
import { goToConsentIfMissing } from "@/shared/messaging/setup-navigation";

type Action = "use" | "discard" | "delete-key" | "remove";
type Status =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "busy" | "failed"; provider: ProviderType; action: Action }>;

const send = (action: Action, provider: ProviderType) => {
  if (action === "use") return ask("settings.use-provider", { provider });
  if (action === "delete-key") return ask("secret.delete", { id: `provider:${provider}` });
  return ask("settings.remove-provider", {
    provider,
    ...(action === "discard" && { onlyTried: true }),
  });
};

/** One change of the list at a time. The new list comes by itself, through the worker's signal. */
export function useProviderActions() {
  const [state, setState] = useState<Status>({ status: "idle" });
  const is = (status: Status["status"], action: Action, provider: ProviderType) =>
    state.status === status &&
    state.status !== "idle" &&
    state.action === action &&
    state.provider === provider;

  /** True: it is done. */
  const run = async (action: Action, provider: ProviderType): Promise<boolean> => {
    if (state.status === "busy") return false;
    setState({ status: "busy", provider, action });
    const answer = await isDone(action, provider);
    setState(answer ? { status: "idle" } : { status: "failed", provider, action });
    return answer;
  };
  return {
    run,
    isBusy: (action: Action, provider: ProviderType) => is("busy", action, provider),
    hasFailed: (action: Action, provider: ProviderType) => is("failed", action, provider),
    clear: () => setState({ status: "idle" }),
  };
}

async function isDone(action: Action, provider: ProviderType): Promise<boolean> {
  const answer = await send(action, provider);
  if (!answer.ok) goToConsentIfMissing(answer.error);
  return answer.ok;
}
