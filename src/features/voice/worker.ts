import type { VoiceProfile } from "@/shared/messaging/contracts";
import type { FeatureWorker } from "@/shared/messaging/gate";
import type { Vault } from "@/shared/storage/vault";
import { isEmptyVoice } from "./domain/voice-values";

async function readVoice(vault: Pick<Vault, "getVoice">) {
  const stored = await vault.getVoice();
  if (stored.status === "ok") return { status: "ok", voice: stored.value } as const;
  return { status: stored.status === "missing" ? "none" : "damaged", voice: null } as const;
}

/** Only the app page may ask for these: the contract names no other sender (NR-117). */
export const voiceWorker: FeatureWorker = ({ vault }) => {
  const save = (voice: VoiceProfile) =>
    // Nothing to keep. A record would say that there is a voice.
    isEmptyVoice(voice) ? vault.deleteVoice() : vault.putVoice(voice);
  return {
    "voice.get": () => readVoice(vault),
    "voice.save": async ({ message }) => {
      await save(message.voice);
      return {};
    },
    "voice.delete": async () => {
      await vault.deleteVoice();
      return {};
    },
  };
};
