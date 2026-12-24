import { inSetupTurn } from "@/features/providers/application/in-turn";
import { MESSAGES, type RequestFrom } from "@/shared/messaging/contracts";
import type { WorkerServices } from "@/shared/messaging/gate";

type Services = Pick<WorkerServices, "state" | "vault">;
export type Item = RequestFrom<"app", "data.delete">["item"];

/**
 * Deletes one item, as the table of architecture §6 says. Keys and the voice have messages of their
 * own. Every change is announced, and with it running jobs are checked and the trigger is taken out.
 */
export function createDeleteItem({ state, vault }: Services) {
  /** Saved keys stay, as rows of their own. One that was only tried belongs to a setup that goes. */
  const deleteSettings = () =>
    inSetupTurn(async () => {
      for (const id of MESSAGES["secret.delete"].requests.app.shape.id.options) {
        if (await vault.trial.describeSecret(id)) await vault.trial.deleteSecret(id);
      }
      await state.deleteSettings();
    });
  const deletions: Readonly<Record<Item, () => Promise<void>>> = {
    settings: deleteSettings,
    consent: state.deleteConsent,
    usage: state.deleteUsage,
    activation: state.deleteActivationFlag,
    "install-time": state.deleteInstallTime,
  };
  return (item: Item): Promise<void> => deletions[item]();
}
