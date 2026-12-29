/** Where a setup step leads to. The address after `#` is the page. */
import { firstRoute, hrefOf } from "@/shared/config/routes";
import { ask } from "./client";
import type { AppError } from "./errors";

/** Goes on with the first step that is not finished. The start page tells if that is not known. */
export async function goToNextStep(): Promise<void> {
  const state = await ask("state.get", {});
  window.location.hash = state.ok ? hrefOf(firstRoute(state.data)) : "#/";
}

/** True if a step was opened before the user agreed. Then the first step opens instead. */
export function goToConsentIfMissing(error: AppError): boolean {
  if (error.code !== "policy" || error.reason !== "consent_missing") return false;
  window.location.hash = hrefOf("consent");
  return true;
}
