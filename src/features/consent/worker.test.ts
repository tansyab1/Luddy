import { beforeEach, describe, expect, it, vi } from "vitest";
import { useEmptyDatabase } from "../../../tests/setup/indexed-db";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import type { Call, Handlers, WorkerServices } from "@/shared/messaging/gate";
import { createWorkerEvents } from "@/shared/messaging/worker-events";
import { StorageError } from "@/shared/storage/database";
import { guardedArea } from "@/shared/storage/session-area";
import { createSessionStore } from "@/shared/storage/session-store";
import { createStateRepository } from "@/shared/storage/state-repository";
import { stopWrites } from "@/shared/storage/write-stop";
import { createVault } from "@/shared/storage/vault";
import { consentWorker } from "./worker";

const NOW = new Date("2026-12-24T10:00:00.000Z");
const createTab = vi.fn<(tab: object) => Promise<object>>();
const onFailure = vi.fn();

let services: WorkerServices;
let handlers: Handlers;

const agree = (disclosureVersion: number) => {
  const message = { v: 1, type: "consent.agree", disclosureVersion };
  return handlers["consent.agree"]?.({ from: "app", message } as Call<"consent.agree">);
};
const install = () => services.events.publish({ type: "extension.installed" });
const installedAt = async () => {
  const stored = await services.state.readActivation();
  return stored.status === "ok" ? stored.value.installedAt : stored.status;
};

beforeEach(() => {
  useEmptyDatabase();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  onFailure.mockReset();
  createTab.mockReset().mockResolvedValue({});
  vi.stubGlobal("chrome", {
    runtime: { getURL: (path: string) => `chrome-extension://luddy${path}` },
    tabs: { create: createTab },
  });
  const onWrite = () => Promise.resolve();
  const sessionArea = guardedArea(createFakeSessionArea().area);
  services = {
    state: createStateRepository({ onWrite }),
    vault: createVault({ session: sessionArea, onWrite }),
    ...{ session: createSessionStore(sessionArea), sessionArea },
    events: createWorkerEvents(onFailure),
    logger: { log: () => Promise.resolve() },
  };
  handlers = consentWorker(services);
  return () => vi.useRealTimers();
});

describe("agreeing", () => {
  it("stores the version that was shown and the time", async () => {
    expect(await services.state.consentStatus()).toBe("missing");
    expect(await agree(DISCLOSURE_VERSION)).toEqual({});

    expect(await services.state.readConsent()).toEqual({
      status: "ok",
      value: { version: DISCLOSURE_VERSION, agreedAt: NOW.toISOString() },
    });
  });

  it.each([DISCLOSURE_VERSION - 1, DISCLOSURE_VERSION + 1])(
    "to another version than the current one (%i) is no consent",
    async (version) => {
      await expect(agree(version)).rejects.toMatchObject({
        error: { code: "E9", reason: "disclosure_outdated" },
      });

      expect(await services.state.consentStatus()).toBe("missing");
    },
  );

  it("fails if it cannot be stored", async () => {
    vi.spyOn(services.state, "saveConsent").mockRejectedValue(new StorageError("made up"));

    await expect(agree(DISCLOSURE_VERSION)).rejects.toBeInstanceOf(StorageError);
    expect(await services.state.consentStatus()).toBe("missing");
  });
});

describe("installing", () => {
  it("stores the time and opens the disclosure once", async () => {
    await install();

    expect(await installedAt()).toBe(NOW.toISOString());
    expect(createTab).toHaveBeenCalledExactlyOnceWith({
      url: "chrome-extension://luddy/app.html#/consent",
    });
  });

  it("a second time does not change the time", async () => {
    await install();
    vi.setSystemTime("2027-01-05T10:00:00.000Z");
    await install();

    expect(await installedAt()).toBe(NOW.toISOString());
  });

  it("one part that fails does not stop the other", async () => {
    vi.spyOn(services.state, "recordInstall").mockRejectedValue(new StorageError("made up"));
    await install();
    expect(createTab).toHaveBeenCalledOnce();

    vi.restoreAllMocks();
    createTab.mockRejectedValue(new Error("made up"));
    await install();
    expect(await installedAt()).toBe(NOW.toISOString());
    expect(onFailure).toHaveBeenCalledTimes(2);
  });

  it("no other write brings the time back", async () => {
    await agree(DISCLOSURE_VERSION);

    expect(await installedAt()).toBe("missing");
  });
});

describe("withdrawing (AC-016d)", () => {
  const withdraw = () =>
    handlers["consent.withdraw"]?.({ from: "app", message: { v: 1, type: "consent.withdraw" } });

  it("removes the consent and the accepted search notice, and keeps the other settings", async () => {
    await agree(DISCLOSURE_VERSION);
    await services.state.updateSettings({ mode: "side-panel", searchNoticeAcceptedFor: "openai" });
    expect(await withdraw()).toEqual({});
    expect(await services.state.readConsent()).toEqual({ status: "missing" });
    expect(await services.state.readSettings()).toMatchObject({
      value: { mode: "side-panel", searchNoticeAcceptedFor: null },
    });
  });

  it("after everything was deleted, only agreeing makes Luddy store again (NR-118)", async () => {
    stopWrites();
    await expect(services.state.updateSettings({ mode: "side-panel" })).rejects.toThrow();
    await agree(DISCLOSURE_VERSION);
    expect(await services.state.consentStatus()).toBe("given");
    await services.state.updateSettings({ mode: "side-panel" });
  });
});
