import { contextSizeReader, modelFactReader } from "@/features/providers/worker";
import type { FeatureWorker } from "@/shared/messaging/gate";
import { activate } from "./application/activate";
import { viewState } from "./application/view-state";

export const inPageWorker: FeatureWorker = (services) => ({
  "page.view-state": ({ tabId }) =>
    viewState(
      { ...services, readModelFact: modelFactReader(), contextSizeOf: contextSizeReader() },
      tabId,
    ),
  "page.activate": async ({ tabId }) => {
    await activate(tabId);
    return {};
  },
});
