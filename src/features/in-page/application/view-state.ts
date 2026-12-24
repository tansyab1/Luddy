import { budgetFor, type ReadContextSize } from "@/features/drafting/application/budget-for";
import { activeDestination } from "@/features/providers/application/stored-destination";
import { publicDestination } from "@/features/providers/domain/destination";
import type { ReadModelFact } from "@/features/providers/infrastructure/ollama-model-facts";
import type { ResponseData } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import type { WorkerServices } from "@/shared/messaging/gate";

type Options = Pick<WorkerServices, "state" | "session"> &
  Readonly<{ readModelFact: ReadModelFact; contextSizeOf: ReadContextSize }>;

/**
 * All that LinkedIn's page learns about the settings: the words of the destination line, how much
 * text fits, and whether a draft from findings waits. The gate has checked consent and mode.
 */
export async function viewState(
  { state, session, readModelFact, contextSizeOf }: Options,
  tabId: number,
): Promise<ResponseData<"page.view-state">> {
  const { status } = await state.readSettings();
  if (status === "unreadable") throw new AppFailure({ code: "E9", reason: "settings_unreadable" });
  const { line, place } = await activeDestination({ state, readModelFact });
  return {
    destination: publicDestination(line),
    textBudget: place && (await budgetFor(place, contextSizeOf)),
    pendingIntentId: await session.pendingIntentId(tabId),
  };
}
