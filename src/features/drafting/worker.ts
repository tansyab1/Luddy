import { providerAccess } from "@/features/providers/worker";
import { createReadVoice } from "@/features/voice/application/voice-for-drafts";
import type { Sender } from "@/shared/messaging/contracts";
import type { FeatureWorker, WorkerServices } from "@/shared/messaging/gate";
import type { FeatureJobs, JobContext } from "@/shared/messaging/jobs";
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
      if (call.from === "page") await services.events.publish({ type: "work.changed" });
      return {};
    },
    "workspace.discard": async ({ message: { tabId } }) => {
      await manage.discard(tabId);
      return {};
    },
  };
};

/** An open panel shows the drafts of its tab, and learns of its own jobs by itself. */
const thenTell =
  <Call extends Readonly<{ from: Sender }>, Result>(
    { events }: Pick<WorkerServices, "events">,
    run: (call: Call, context: JobContext) => Promise<Result>,
  ) =>
  async (call: Call, context: JobContext): Promise<Result> => {
    const result = await run(call, context);
    if (call.from === "page") await events.publish({ type: "work.changed" });
    return result;
  };

export const draftingJobs: FeatureJobs = (services) => {
  const { draft, adjust } = createDraftJobs({
    ...providerAccess(services),
    readVoice: createReadVoice(services.vault),
    session: services.session,
  });
  return { draft: thenTell(services, draft), adjust: thenTell(services, adjust) };
};
