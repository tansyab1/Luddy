import { providerAccess } from "@/features/providers/worker";
import type { FeatureWorker } from "@/shared/messaging/gate";
import type { FeatureJobs } from "@/shared/messaging/jobs";
import { createDraftJobs } from "./application/draft-jobs";
import { manageDraftSet } from "./application/draft-set";

/** A page's tab is the one that Chrome names. The panel says which tab it stands beside. */
type FromTab =
  | Readonly<{ from: "page"; tabId: number }>
  | Readonly<{ from: "panel"; message: Readonly<{ tabId: number }> }>;
const tabOf = (call: FromTab) => (call.from === "page" ? call.tabId : call.message.tabId);

export const draftingWorker: FeatureWorker = (services) => {
  const manage = manageDraftSet(services);
  return {
    "draft.used": async (call) => {
      await manage.use(tabOf(call), call.message);
      return {};
    },
    "workspace.save-edit": async (call) => {
      await manage.saveEdit(tabOf(call), call.message);
      return {};
    },
    "workspace.discard": async ({ message: { tabId } }) => {
      await manage.discard(tabId);
      return {};
    },
  };
};

export const draftingJobs: FeatureJobs = (services) =>
  createDraftJobs({ ...providerAccess(services), session: services.session });
