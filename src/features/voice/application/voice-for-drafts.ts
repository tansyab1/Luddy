import type { VoiceProfile } from "@/shared/messaging/contracts";
import type { Vault } from "@/shared/storage/vault";

export type ReadVoice = () => Promise<VoiceProfile | null>;

/**
 * The voice for a request of drafting, and for nothing else: no research, search or comparison may
 * use it (NR-110). A damaged one counts as none here; the settings show it as damaged.
 */
export const createReadVoice =
  (vault: Pick<Vault, "getVoice">): ReadVoice =>
  async () => {
    const stored = await vault.getVoice();
    return stored.status === "ok" ? stored.value : null;
  };

/** For how much text fits. If the store does not answer now, the job will say so. */
export const readVoiceIfPossible = (vault: Pick<Vault, "getVoice">): ReturnType<ReadVoice> =>
  createReadVoice(vault)().catch(() => null);
