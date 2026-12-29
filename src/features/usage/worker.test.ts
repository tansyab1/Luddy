import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import type { WorkerServices } from "@/shared/messaging/gate";
import { createWorkerEvents, type WorkerEvent } from "@/shared/messaging/worker-events";
import { createStateRepository } from "@/shared/storage/state-repository";
import { putRaw, rawRecords, useEmptyDatabase } from "../../../tests/setup/indexed-db";
import { usageWorker } from "./worker";

const START = "2026-12-23T10:00:00.000Z";
const HOUR_MS = 3_600_000;
const SET = crypto.randomUUID();
const shown = {
  ...{ type: "job.finished", kind: "draft", outcome: "completed", providerType: "openai" },
} as const satisfies WorkerEvent;

const onFailure = vi.fn();
const onWrite = vi.fn(() => Promise.resolve());
const state = createStateRepository({ onWrite });
let publish: (event: WorkerEvent) => Promise<void>;

const agree = () => state.saveConsent({ version: DISCLOSURE_VERSION, agreedAt: START });
const counts = async () => {
  const usage = await state.readUsage();
  if (usage.status !== "ok") throw new Error(`the counts are ${usage.status}`);
  return Object.fromEntries(usage.value.map(({ event, count }) => [event, count]));
};
const flag = async () => {
  const activation = await state.readActivation();
  return activation.status === "ok" ? activation.value.activatedWithin24h : activation.status;
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(START) });
  onFailure.mockClear();
  useEmptyDatabase();
  const events = createWorkerEvents(onFailure);
  usageWorker({ state, events } as unknown as WorkerServices);
  publish = events.publish;
  await state.recordInstall(START);
  await agree();
});
afterEach(() => vi.useRealTimers());

describe("usage counts", () => {
  it("counts each of the eight events when its source is published", async () => {
    const finished = { ...shown, kind: "research" } as const;
    for (const event of [
      { type: "extension.installed" },
      { ...shown, kind: "test" },
      shown,
      finished,
      { ...shown, outcome: "E3" },
      { type: "draft.used", setId: SET, how: "insert" },
      { type: "draft.used", setId: SET, how: "copy" },
    ] as const) {
      await publish(event);
    }
    expect(await counts()).toEqual({
      ...{ installed: 1, provider_connected: 1, suggestions_shown: 1, research_shown: 1 },
      ...{ draft_inserted: 1, draft_copied: 1, request_completed: 2, request_failed: 1 },
    });
    expect(onFailure).not.toHaveBeenCalled();
  });

  it("stores the day, the provider type and the outcome, and nothing else", async () => {
    await publish({ ...shown, kind: "adjust", outcome: "E3" });
    expect(await state.readUsage()).toEqual({
      status: "ok",
      value: [
        {
          ...{ date: "2026-12-23", event: "request_failed" },
          ...{ providerType: "openai", outcome: "e3", count: 1 },
        },
      ],
    });
  });

  it("counts the installation before the user has agreed to anything", async () => {
    await state.deleteConsent();
    await publish({ type: "extension.installed" });
    expect(await counts()).toEqual({ installed: 1 });
  });

  it("writes nothing else without consent, also if a job ends right after it was taken back", async () => {
    await state.deleteConsent();
    const before = await rawRecords("state");
    onWrite.mockClear();
    await publish(shown);
    await publish({ ...shown, outcome: "consent_missing" });
    await publish({ type: "draft.used", setId: SET, how: "copy" });
    expect(await rawRecords("state")).toEqual(before);
    expect(onWrite).not.toHaveBeenCalled();
  });
});

describe("the activation flag", () => {
  it("is yes after a set in time, and stays yes", async () => {
    await publish(shown);
    expect(await flag()).toBe("yes");
    vi.setSystemTime(Date.parse(START) + 48 * HOUR_MS);
    await publish(shown);
    expect(await flag()).toBe("yes");
  });

  it("is no after the first set that comes too late", async () => {
    vi.setSystemTime(Date.parse(START) + 24 * HOUR_MS + 60_000);
    await publish(shown);
    expect(await flag()).toBe("no");
  });

  it("a failed, adjusted or researched one is no first set", async () => {
    await publish({ ...shown, outcome: "E3" });
    await publish({ ...shown, kind: "adjust" });
    await publish({ ...shown, kind: "research" });
    expect(await flag()).toBe("unset");
  });

  it("a deleted flag stays unset, and so does one without an install time", async () => {
    await publish(shown);
    await state.deleteActivationFlag();
    await publish(shown);
    expect(await flag()).toBe("unset");
    expect(await state.readActivation()).toMatchObject({ value: { installedAt: START } });

    useEmptyDatabase();
    await agree();
    await state.recordInstall(START);
    await state.deleteInstallTime();
    await publish(shown);
    expect(await flag()).toBe("unset");
  });

  it("a damaged count does not stop the flag", async () => {
    await publish(shown);
    await state.deleteActivationFlag();
    const keys = Object.keys(await rawRecords("state")).filter((key) => key.startsWith("usage"));
    for (const key of keys) await putRaw("state", key, "damaged");
    await putRaw("state", "activation", {
      ...{ schemaVersion: 1, installedAt: START, activatedWithin24h: "unset" },
    });
    await publish(shown);
    expect(await flag()).toBe("yes");
    expect(onFailure).toHaveBeenCalled();
  });
});
