import { syncTriggerScript } from "@/features/in-page/application/trigger-registration";
import { removeAllAccess } from "@/features/providers/infrastructure/host-access";
import { createUsageCounter } from "@/features/usage/application/usage-counter";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { createBroadcast } from "@/shared/messaging/broadcast";
import type { FeatureWorker } from "@/shared/messaging/gate";
import { eraseDatabase } from "@/shared/storage/database";
import { allowWrites, duringDeletion, stopWrites } from "@/shared/storage/write-stop";
import { createDeleteEverything } from "./application/delete-everything";
import { createDeleteItem } from "./application/delete-item";
import { createListData } from "./application/list-data";

export const privacyDataWorker: FeatureWorker = ({ state, vault, sessionArea }) => {
  const { settleFlag } = createUsageCounter(state);
  const deleteItem = createDeleteItem({ state, vault });
  const deleteEverything = createDeleteEverything({
    state,
    session: sessionArea,
    eraseDatabase,
    writes: { stop: stopWrites, allow: allowWrites },
    tell: () => createBroadcast({ api: chrome, hasInPage: HAS_IN_PAGE })(),
    removeTrigger: () => (HAS_IN_PAGE ? syncTriggerScript(state) : Promise.resolve()),
    giveUpAccess: removeAllAccess,
  });
  return {
    "data.list": createListData({ state, vault, settleFlag: () => settleFlag(false) }),
    "data.delete": async ({ message: { item } }) => {
      await deleteItem(item);
      return {};
    },
    "data.delete-all": async () => {
      await duringDeletion(deleteEverything());
      return {};
    },
  };
};
