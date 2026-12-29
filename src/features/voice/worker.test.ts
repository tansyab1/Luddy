import { beforeEach, describe, expect, it } from "vitest";
import type { VoiceProfile } from "@/shared/messaging/contracts";
import type { WorkerServices } from "@/shared/messaging/gate";
import { createVault } from "@/shared/storage/vault";
import { inStore } from "@/shared/storage/database";
import { useEmptyDatabase } from "../../../tests/setup/indexed-db";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import { EMPTY_VOICE } from "./domain/voice-values";
import { voiceWorker } from "./worker";

const voice: VoiceProfile = {
  ...EMPTY_VOICE,
  tone: "warm",
  expertise: "Marker expertise",
  samples: ["Marker sample"],
};
const app = { from: "app" } as const;
const setUp = () => {
  const vault = createVault({
    session: createFakeSessionArea().area,
    onWrite: () => Promise.resolve(),
  });
  const handlers = voiceWorker({ vault } as WorkerServices);
  return {
    vault,
    get: () => handlers["voice.get"]?.({ ...app, message: { v: 1, type: "voice.get" } }),
    save: (value: VoiceProfile) =>
      handlers["voice.save"]?.({ ...app, message: { v: 1, type: "voice.save", voice: value } }),
    clear: () => handlers["voice.delete"]?.({ ...app, message: { v: 1, type: "voice.delete" } }),
  };
};
const onDisk = () => inStore("vault", "readonly", (store) => store.getAll());

beforeEach(() => useEmptyDatabase());

describe("the voice in the worker", () => {
  it("is stored encrypted, and given back", async () => {
    const { get, save } = setUp();
    expect(await get()).toEqual({ status: "none", voice: null });
    await save(voice);
    expect(await get()).toEqual({ status: "ok", voice });
    const bytes = (await onDisk()).map((record) => JSON.stringify(record));
    expect(bytes.join()).not.toContain("Marker");
  });

  it("is gone after it is cleared (AC-022d), or saved with nothing in it", async () => {
    const { get, save, clear } = setUp();
    await save(voice);
    await clear();
    expect(await get()).toEqual({ status: "none", voice: null });
    await save(voice);
    await save(EMPTY_VOICE);
    expect(await get()).toEqual({ status: "none", voice: null });
  });

  it("a record that cannot be read is reported, and never guessed", async () => {
    const { get, save, vault } = setUp();
    await save(voice);
    await inStore("vault", "readwrite", (store) => store.delete("vault-key"));
    expect(await vault.getVoice()).toEqual({ status: "unreadable" });
    expect(await get()).toEqual({ status: "damaged", voice: null });
  });
});
