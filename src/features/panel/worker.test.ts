import { describe, expect, it, vi } from "vitest";
import { MESSAGES } from "@/shared/messaging/contracts";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { ReadResult } from "@/shared/storage/records";
import { panelWorker } from "./worker";

type Stored = Readonly<{ settings: ReadResult<never>; consent: ReadResult<never> }>;
const NOTHING: Stored = { settings: { status: "missing" }, consent: { status: "missing" } };

const ask = ({ settings, consent }: Stored) => {
  vi.stubGlobal("chrome", { runtime: { getManifest: () => ({ version: "1.2.3" }) } });
  const state = {
    readSettings: () => Promise.resolve(settings),
    readConsent: () => Promise.resolve(consent),
  };
  const { "worker.health": health } = panelWorker({ state } as unknown as WorkerServices);
  return health?.({ from: "app", message: { v: 1, type: "worker.health" } });
};

describe("worker.health", () => {
  it("gives the version and the parts of this build", async () => {
    const health = await ask(NOTHING);

    expect(health).toEqual({
      version: "1.2.3",
      parts: { searchServices: ["tavily"], gemini: true, inPage: true },
      storage: "ok",
    });
    expect(MESSAGES["worker.health"].response.safeParse(health).success).toBe(true);
  });

  it.each(["settings", "consent"])("says that the %s cannot be read", async (damaged) => {
    const health = await ask({ ...NOTHING, [damaged]: { status: "unreadable" } });

    expect(health).toMatchObject({ storage: "unreadable" });
  });
});
