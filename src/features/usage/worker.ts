import type { FeatureWorker } from "@/shared/messaging/gate";
import { createUsageCounter } from "./application/usage-counter";
import { isSetShown } from "./domain/usage-rules";

/** Only listens. Each count and the flag have a subscriber, so a failure of one stops no other. */
export const usageWorker: FeatureWorker = ({ state, events }) => {
  const usage = createUsageCounter(state);
  events.subscribe("extension.installed", usage.countInstall);
  events.subscribe("job.finished", usage.count);
  events.subscribe("job.finished", (event) => usage.settleFlag(isSetShown(event)));
  events.subscribe("draft.used", usage.count);
  return {};
};
