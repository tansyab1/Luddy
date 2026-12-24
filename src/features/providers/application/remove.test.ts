import { beforeEach, describe, expect, it, vi } from "vitest";
import { rawRecords, useEmptyDatabase } from "../../../../tests/setup/indexed-db";
import { createFakeSessionArea } from "../../../../tests/setup/session-area";
import type { ProviderType } from "@/shared/messaging/errors";
import { StorageError } from "@/shared/storage/database";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { removeProviders } from "./remove";

const KEY = "made-up-words-for-a-test-wxyz";
const OTHER_KEY = "other-made-up-words-1234";
const [HERE, THERE] = ["https://a.invalid", "https://b.invalid"];
const ID = "provider:compatible";
const onWrite = vi.fn(() => Promise.resolve());

let state = createStateRepository({ onWrite });
let vault = createVault({ session: createFakeSessionArea().area, onWrite });
const removeAccess = vi.fn<(origin: string) => Promise<void>>();
const remover = () => removeProviders({ state, vault, removeAccess });

const config = (type: ProviderType, baseUrl: string) => ({
  type,
  model: "m",
  baseUrl,
  jsonMode: null,
  lastTestedAt: null,
});
const key = (value: string, origin: string, keyMode: "stored" | "session" = "stored") => ({
  value,
  origin,
  keyMode,
});
const activeProvider = async () => {
  const settings = await state.readSettings();
  return settings.status === "ok" ? settings.value.activeProvider : null;
};

beforeEach(async () => {
  useEmptyDatabase();
  onWrite.mockClear();
  removeAccess.mockReset().mockResolvedValue();
  state = createStateRepository({ onWrite });
  vault = createVault({ session: createFakeSessionArea().area, onWrite });
  await state.saveProvider(config("compatible", `${HERE}/v1`));
  await state.saveTrial(config("compatible", `${THERE}/v1`));
  await vault.putSecret(ID, key(KEY, HERE));
  await vault.trial.putSecret(ID, key(OTHER_KEY, THERE, "session"));
  await state.updateSettings({ activeProvider: "compatible" });
});

describe("removing a provider", () => {
  it("deletes the keys, the configuration, the access, and that it is active", async () => {
    await remover().removeProvider({ provider: "compatible" });

    expect(await vault.describeSecret(ID)).toBeNull();
    expect(await vault.trial.describeSecret(ID)).toBeNull();
    expect(await state.readProvider("compatible")).toEqual({ status: "missing" });
    expect(await state.readTrial("compatible")).toEqual({ status: "missing" });
    expect(await activeProvider()).toBeNull();
    expect(removeAccess.mock.calls).toEqual([[HERE], [THERE]]);
    expect(Object.keys(await rawRecords("vault"))).toEqual(["vault-key"]);
    expect(onWrite).toHaveBeenCalled();
  });

  it("leaves another active provider alone, and the access that it needs", async () => {
    await state.saveProvider(config("ollama", `${HERE}/`));
    await state.updateSettings({ activeProvider: "ollama" });
    await remover().removeProvider({ provider: "compatible" });

    expect(await activeProvider()).toBe("ollama");
    expect(removeAccess.mock.calls).toEqual([[THERE]]);
  });

  it("keeps the access of an address that another provider only tries", async () => {
    await state.saveTrial(config("ollama", HERE));
    await remover().removeProvider({ provider: "compatible" });

    expect(removeAccess.mock.calls).toEqual([[THERE]]);
  });

  it("removes one that was only tried, and one that is not there without an error", async () => {
    await state.saveTrial(config("ollama", "http://localhost:11434"));
    await remover().removeProvider({ provider: "ollama" });
    await remover().removeProvider({ provider: "openai" });

    expect(await state.readTrial("ollama")).toEqual({ status: "missing" });
    expect(removeAccess.mock.calls).toEqual([["http://localhost:11434"]]);
    expect(await activeProvider()).toBe("compatible");
  });

  it("stays in the list if Chrome does not take the access back, and can be repeated", async () => {
    removeAccess.mockRejectedValueOnce(new Error("made up"));
    await expect(remover().removeProvider({ provider: "compatible" })).rejects.toThrow();

    expect(await vault.describeSecret(ID)).toBeNull();
    expect(await state.readProvider("compatible")).toMatchObject({ status: "ok" });
    await remover().removeProvider({ provider: "compatible" });
    expect(await state.readProvider("compatible")).toEqual({ status: "missing" });
    expect(await activeProvider()).toBeNull();
  });

  it("changes nothing else if the key cannot be deleted", async () => {
    vault = {
      ...vault,
      deleteSecret: () => Promise.reject(new StorageError("made up")),
    };
    await expect(remover().removeProvider({ provider: "compatible" })).rejects.toThrow();

    expect(await state.readProvider("compatible")).toMatchObject({ status: "ok" });
    expect(await activeProvider()).toBe("compatible");
    expect(removeAccess).not.toHaveBeenCalled();
  });
});

describe("dropping only what was tried", () => {
  it("keeps the setup that works, its key and its access", async () => {
    await remover().removeProvider({ provider: "compatible", onlyTried: true });

    expect(await vault.trial.describeSecret(ID)).toBeNull();
    expect(await state.readTrial("compatible")).toEqual({ status: "missing" });
    expect(await vault.describeSecret(ID)).toMatchObject({ status: "ok", last4: "wxyz" });
    expect(await state.readProvider("compatible")).toMatchObject({ status: "ok" });
    expect(await activeProvider()).toBe("compatible");
    expect(removeAccess.mock.calls).toEqual([[THERE]]);
  });

  it("keeps the access if the working setup has the same address", async () => {
    await state.saveTrial(config("compatible", `${HERE}/v2`));
    await remover().removeProvider({ provider: "compatible", onlyTried: true });

    expect(removeAccess).not.toHaveBeenCalled();
  });
});

describe("deleting only a key", () => {
  it("deletes it in both places and keeps the configuration", async () => {
    await remover().deleteKey(ID);

    expect(await vault.describeSecret(ID)).toBeNull();
    expect(await vault.trial.describeSecret(ID)).toBeNull();
    expect(await state.readProvider("compatible")).toMatchObject({ status: "ok" });
  });
});
