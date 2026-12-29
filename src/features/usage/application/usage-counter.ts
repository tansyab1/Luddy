import type { WorkerServices } from "@/shared/messaging/gate";
import { countsOf, flagOf } from "../domain/usage-rules";

type State = Pick<WorkerServices["state"], "addUsage" | "addUsageIfAgreed" | "settleActivation">;

/** The day in UTC, as the removal of old counts reckons it. */
const today = () => new Date().toISOString().slice(0, "2026-01-01".length);

export const createUsageCounter = (state: State) => ({
  /** The installation comes before anybody can agree. Everything else needs consent. */
  countInstall: async (): Promise<void> => {
    for (const count of countsOf({ type: "extension.installed" })) {
      await state.addUsage({ date: today(), ...count });
    }
  },
  count: async (
    event: Exclude<Parameters<typeof countsOf>[0], { type: "extension.installed" }>,
  ) => {
    for (const count of countsOf(event)) await state.addUsageIfAgreed({ date: today(), ...count });
  },
  /** Also for a look at the data: after 24 hours without a set the answer is no. */
  settleFlag: (isSetShown: boolean): Promise<void> =>
    state.settleActivation((activation) => flagOf(activation, { now: Date.now(), isSetShown })),
});
