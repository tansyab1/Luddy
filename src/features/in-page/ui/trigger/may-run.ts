import { ask } from "@/shared/messaging/client";
import type { PolicyReason } from "@/shared/messaging/errors";

/** The user has said no in Luddy or in Chrome. Every other answer only says that something failed. */
const REFUSALS: readonly PolicyReason[] = ["consent_missing", "mode_off"];

/** Yes only if the worker says so (AC-002a). Null: it has not decided. */
export async function mayRun(): Promise<boolean | null> {
  const answer = await ask("page.view-state", {});
  if (answer.ok) return true;
  const { error } = answer;
  return error.code === "policy" && REFUSALS.includes(error.reason) ? false : null;
}
