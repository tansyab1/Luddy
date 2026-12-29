import { beforeEach, expect, it, vi } from "vitest";
import type { Call, WorkerServices } from "@/shared/messaging/gate";
import { StorageError } from "@/shared/storage/database";
import { modeWorker } from "./worker";

const parts = vi.hoisted(() => ({ HAS_IN_PAGE: true }));
vi.mock("@/shared/config/build-parts", () => parts);

const updateSettings = vi.fn<(change: object) => Promise<void>>();
const contains = vi.fn<(wanted: object) => Promise<boolean>>();

const remove = vi.fn<(wanted: object) => Promise<boolean>>();
/** What the handler did to Chrome and the settings, in order. */
let order: string[] = [];
vi.mock("@/features/in-page/application/trigger-registration", () => ({
  syncTriggerScript: () => {
    order.push("script");
    return Promise.resolve();
  },
}));

const setMode = (mode: "in-page" | "side-panel") => {
  const handlers = modeWorker({ state: { updateSettings } } as unknown as WorkerServices);
  const message = { v: 1, type: "mode.set", mode };
  return handlers["mode.set"]?.({ from: "app", message } as Call<"mode.set">);
};

beforeEach(() => {
  parts.HAS_IN_PAGE = true;
  order = [];
  // The real one sends the signal before it is done.
  updateSettings.mockReset().mockImplementation(() => {
    order.push("stored and told");
    return Promise.resolve();
  });
  contains.mockReset().mockResolvedValue(true);
  remove.mockReset().mockImplementation(() => {
    order.push("access removed");
    return Promise.resolve(true);
  });
  vi.stubGlobal("chrome", {
    permissions: { contains, remove },
    runtime: { getManifest: () => ({}) },
  });
});

it("side panel only: tells the pages, then drops the script, then gives up the access (AC-017c)", async () => {
  expect(await setMode("side-panel")).toEqual({});

  expect(updateSettings).toHaveBeenCalledExactlyOnceWith({ mode: "side-panel" });
  expect(remove).toHaveBeenCalledExactlyOnceWith({ origins: ["https://www.linkedin.com/*"] });
  expect(order).toEqual(["stored and told", "script", "access removed"]);
});

it("side panel only is stored without access that was never given", async () => {
  contains.mockResolvedValue(false);

  expect(await setMode("side-panel")).toEqual({});

  expect(remove).not.toHaveBeenCalled();
});

it("says so if Chrome keeps the access. The mode has changed all the same", async () => {
  remove.mockResolvedValue(false);

  await expect(setMode("side-panel")).rejects.toMatchObject({
    error: { code: "E9", reason: "access_kept" },
  });
  expect(updateSettings).toHaveBeenCalledOnce();
});

it("does not touch any script or access in a build without in-page mode", async () => {
  parts.HAS_IN_PAGE = false;

  expect(await setMode("side-panel")).toEqual({});

  expect(order).toEqual(["stored and told"]);
});

it("stores in-page if Chrome has given access to LinkedIn", async () => {
  expect(await setMode("in-page")).toEqual({});

  expect(contains).toHaveBeenCalledExactlyOnceWith({ origins: ["https://www.linkedin.com/*"] });
  expect(updateSettings).toHaveBeenCalledExactlyOnceWith({ mode: "in-page" });
  expect(order).toEqual(["stored and told", "script"]);
});

it("does not store in-page without that access", async () => {
  contains.mockResolvedValue(false);

  await expect(setMode("in-page")).rejects.toMatchObject({
    error: { code: "E13", reason: "no_access" },
  });
  expect(updateSettings).not.toHaveBeenCalled();
});

it("does not know in-page in a build without it", async () => {
  parts.HAS_IN_PAGE = false;

  await expect(setMode("in-page")).rejects.toMatchObject({
    error: { code: "policy", reason: "mode_off" },
  });
  expect(updateSettings).not.toHaveBeenCalled();
});

it("fails if it cannot be stored", async () => {
  updateSettings.mockRejectedValue(new StorageError("made up"));

  await expect(setMode("side-panel")).rejects.toBeInstanceOf(StorageError);
});
