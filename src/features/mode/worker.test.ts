import { beforeEach, expect, it, vi } from "vitest";
import type { Call, WorkerServices } from "@/shared/messaging/gate";
import { StorageError } from "@/shared/storage/database";
import { modeWorker } from "./worker";

const parts = vi.hoisted(() => ({ HAS_IN_PAGE: true }));
vi.mock("@/shared/config/build-parts", () => parts);

const updateSettings = vi.fn<(change: object) => Promise<void>>();
const contains = vi.fn<(wanted: object) => Promise<boolean>>();

const setMode = (mode: "in-page" | "side-panel") => {
  const handlers = modeWorker({ state: { updateSettings } } as unknown as WorkerServices);
  const message = { v: 1, type: "mode.set", mode };
  return handlers["mode.set"]?.({ from: "app", message } as Call<"mode.set">);
};

beforeEach(() => {
  parts.HAS_IN_PAGE = true;
  updateSettings.mockReset().mockResolvedValue(undefined);
  contains.mockReset().mockResolvedValue(true);
  vi.stubGlobal("chrome", { permissions: { contains } });
});

it("stores side panel only without looking at any access", async () => {
  expect(await setMode("side-panel")).toEqual({});

  expect(updateSettings).toHaveBeenCalledExactlyOnceWith({ mode: "side-panel" });
  expect(contains).not.toHaveBeenCalled();
});

it("stores in-page if Chrome has given access to LinkedIn", async () => {
  expect(await setMode("in-page")).toEqual({});

  expect(contains).toHaveBeenCalledExactlyOnceWith({ origins: ["https://www.linkedin.com/*"] });
  expect(updateSettings).toHaveBeenCalledExactlyOnceWith({ mode: "in-page" });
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
