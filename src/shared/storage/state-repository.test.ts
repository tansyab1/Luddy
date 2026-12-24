import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import {
  breakDatabase,
  putRaw,
  rawRecords,
  storeNamesInDatabase,
  useEmptyDatabase,
} from "../../../tests/setup/indexed-db";
import { DATABASE_NAME, inStore, recordKey, StorageError, STORES } from "./database";
import { parseRecord } from "./records";
import { createStateRepository } from "./state-repository";

const AT = "2026-12-23T10:00:00.000Z";
const consent = { version: DISCLOSURE_VERSION, agreedAt: AT };
const provider = {
  type: "compatible",
  model: "a-model",
  baseUrl: "http://localhost:8080/v1",
  jsonMode: "object",
  lastTestedAt: AT,
} as const;
const settings = {
  mode: "side-panel",
  activeProvider: "compatible",
  searchSource: "tavily",
  searchNoticeAcceptedFor: "tavily",
} as const;
const usage = {
  date: "2026-12-23",
  event: "request_completed",
  providerType: "openai",
  outcome: "ok",
} as const;

const onWrite = vi.fn(() => Promise.resolve());
const repository = createStateRepository({ onWrite });

const stateKeys = async () => Object.keys(await rawRecords("state"));

beforeEach(() => {
  useEmptyDatabase();
  onWrite.mockClear();
});

describe("round trip", () => {
  it("settings: a change keeps the other fields", async () => {
    await repository.updateSettings(settings);
    await repository.updateSettings({ mode: "in-page" });

    expect(await repository.readSettings()).toEqual({
      status: "ok",
      value: { ...settings, mode: "in-page" },
    });
  });

  it("first change starts from settings in which nothing is chosen", async () => {
    await repository.updateSettings({ activeProvider: "openai" });

    expect(await repository.readSettings()).toEqual({
      status: "ok",
      value: {
        mode: null,
        activeProvider: "openai",
        searchSource: "none",
        searchNoticeAcceptedFor: null,
      },
    });
  });

  it("a change that depends on what is stored, all or nothing", async () => {
    await repository.updateSettings(settings);
    await repository.changeSettings((now) => ({ ...now, searchSource: "none" }));
    const refusal = new Error("made up");
    const refuse = () => {
      throw refusal;
    };
    onWrite.mockClear();

    await expect(repository.changeSettings(refuse)).rejects.toBe(refusal);
    expect(onWrite).not.toHaveBeenCalled();
    expect(await repository.readSettings()).toMatchObject({
      value: { ...settings, searchSource: "none" },
    });
  });

  it("an accepted notice in an older form counts as none, and the rest stays", async () => {
    await repository.updateSettings(settings);
    const { schemaVersion } = (await rawRecords("state")).settings as { schemaVersion: number };
    await putRaw("state", "settings", {
      schemaVersion,
      ...settings,
      searchNoticeAcceptedFor: "native",
    });

    expect(await repository.readSettings()).toEqual({
      status: "ok",
      value: { ...settings, searchNoticeAcceptedFor: null },
    });
  });

  it("two changes at the same time are both kept", async () => {
    await Promise.all([
      repository.updateSettings({ mode: "in-page" }),
      repository.updateSettings({ activeProvider: "ollama" }),
    ]);

    expect(await repository.readSettings()).toMatchObject({
      value: { mode: "in-page", activeProvider: "ollama" },
    });
  });

  it("provider configuration, one for each type", async () => {
    await repository.saveProvider(provider);

    expect(await repository.readProvider("compatible")).toEqual({ status: "ok", value: provider });
    expect(await repository.readProvider("openai")).toEqual({ status: "missing" });
    await repository.deleteProvider("compatible");
    expect(await repository.readProvider("compatible")).toEqual({ status: "missing" });
  });

  it("a provider that is being tried, apart from the saved one", async () => {
    await repository.saveProvider(provider);
    await repository.saveTrial({ ...provider, model: "b-model" });

    expect(await repository.readProvider("compatible")).toEqual({ status: "ok", value: provider });
    expect(await repository.readTrial("compatible")).toMatchObject({ value: { model: "b-model" } });
    await repository.deleteProvider("compatible");
    expect(await stateKeys()).toEqual([]);
  });

  it("consent", async () => {
    await repository.saveConsent(consent);

    expect(await repository.readConsent()).toEqual({ status: "ok", value: consent });
    await repository.deleteConsent();
    expect(await repository.readConsent()).toEqual({ status: "missing" });
  });

  it("deleting the settings takes every provider with it and leaves the consent", async () => {
    await repository.saveConsent(consent);
    await repository.updateSettings(settings);
    await repository.saveProvider(provider);
    await repository.saveTrial(provider);

    await repository.deleteSettings();

    expect(await stateKeys()).toEqual(["consent"]);
  });
});

describe("consentStatus", () => {
  it("is given only for the current disclosure", async () => {
    await repository.saveConsent(consent);
    expect(await repository.consentStatus()).toBe("given");

    await repository.saveConsent({ ...consent, version: DISCLOSURE_VERSION - 1 });
    expect(await repository.consentStatus()).toBe("outdated");
  });

  it("is missing without a record", async () => {
    expect(await repository.consentStatus()).toBe("missing");
  });

  it.each([
    ["no version of the record", consent],
    ["a wrong type", { ...consent, schemaVersion: 1, version: "1" }],
    ["no time", { schemaVersion: 1, version: DISCLOSURE_VERSION }],
    ["not an object", "yes"],
  ])("is missing for a damaged record: %s", async (_name, value) => {
    await putRaw("state", "consent", value);

    expect(await repository.readConsent()).toEqual({ status: "unreadable" });
    expect(await repository.consentStatus()).toBe("missing");
  });

  it("is missing when the database does not answer", async () => {
    breakDatabase();

    expect(await repository.readConsent()).toEqual({ status: "unreadable" });
    expect(await repository.consentStatus()).toBe("missing");
  });

  it("sees a change made by someone else at once", async () => {
    await repository.saveConsent(consent);
    expect(await repository.consentStatus()).toBe("given");

    await createStateRepository({ onWrite }).deleteConsent();

    expect(await repository.consentStatus()).toBe("missing");
  });
});

describe("activation", () => {
  it("stores the install time once, also after it was deleted", async () => {
    await repository.recordInstall(AT);
    await repository.recordInstall("2027-01-01T00:00:00.000Z");
    expect(await repository.readActivation()).toEqual({
      status: "ok",
      value: { installedAt: AT, activatedWithin24h: "unset", isFlagDeleted: false },
    });

    await repository.updateActivation({ installedAt: null });
    await repository.recordInstall(AT);

    expect(await repository.readActivation()).toMatchObject({ value: { installedAt: null } });
  });

  it("keeps the install time when the flag changes", async () => {
    await repository.recordInstall(AT);
    await repository.updateActivation({ activatedWithin24h: "yes" });

    expect(await repository.readActivation()).toEqual({
      status: "ok",
      value: { installedAt: AT, activatedWithin24h: "yes", isFlagDeleted: false },
    });
  });
});

describe("the flag, worked out from what is stored", () => {
  const decide = vi.fn<Parameters<typeof repository.settleActivation>[0]>();
  beforeEach(() => void decide.mockReset().mockReturnValue("yes"));

  it("is written only if there is something to say and the user has agreed", async () => {
    await repository.recordInstall(AT);
    await repository.settleActivation(decide);
    expect(decide).not.toHaveBeenCalled();

    await repository.saveConsent(consent);
    onWrite.mockClear();
    decide.mockReturnValueOnce(null);
    await repository.settleActivation(decide);
    expect(onWrite).not.toHaveBeenCalled();
    await repository.settleActivation(decide);
    expect(onWrite).toHaveBeenCalledOnce();
    expect(await repository.readActivation()).toMatchObject({
      value: { installedAt: AT, activatedWithin24h: "yes" },
    });
  });

  it("without a record nothing is written, so nothing comes back after a deletion", async () => {
    await repository.saveConsent(consent);
    await repository.settleActivation(decide);
    expect(await stateKeys()).toEqual(["consent"]);
  });

  it("deleting it is remembered, and the install time can go alone", async () => {
    await repository.recordInstall(AT);
    await repository.deleteActivationFlag();
    expect(await repository.readActivation()).toEqual({
      status: "ok",
      value: { installedAt: AT, activatedWithin24h: "unset", isFlagDeleted: true },
    });
    await repository.deleteInstallTime();
    expect(await repository.readActivation()).toMatchObject({ value: { installedAt: null } });
  });
});

describe("usage counts", () => {
  it("with addUsageIfAgreed, none is kept without consent", async () => {
    await repository.addUsageIfAgreed(usage);
    expect(await stateKeys()).toEqual([]);
    expect(onWrite).not.toHaveBeenCalled();
    await repository.saveConsent({ ...consent, version: DISCLOSURE_VERSION + 1 });
    await repository.addUsageIfAgreed(usage);
    expect(await stateKeys()).toEqual(["consent"]);
    await repository.saveConsent(consent);
    await repository.addUsageIfAgreed(usage);
    expect(await repository.readUsage()).toEqual({ status: "ok", value: [{ ...usage, count: 1 }] });
  });

  it("adds up the same event of a day and keeps different ones apart", async () => {
    await Promise.all([repository.addUsage(usage), repository.addUsage(usage)]);
    await repository.addUsage({ ...usage, providerType: null });

    const read = await repository.readUsage();

    expect(read).toMatchObject({ status: "ok" });
    expect(read.status === "ok" && read.value).toHaveLength(2);
    expect(read.status === "ok" && read.value).toContainEqual({ ...usage, count: 2 });
  });

  it("removes what is older than 90 days when it writes", async () => {
    await repository.addUsage({ ...usage, date: "2026-09-23" });
    await repository.addUsage({ ...usage, date: "2026-09-24" });
    await repository.addUsage(usage);

    const read = await repository.readUsage();

    expect(read.status === "ok" && read.value.map(({ date }) => date)).toEqual([
      "2026-09-24",
      "2026-12-23",
    ]);
  });

  it("deletes all counts and nothing else", async () => {
    await repository.saveConsent(consent);
    await repository.addUsage(usage);

    await repository.deleteUsage();

    expect(await repository.readUsage()).toEqual({ status: "ok", value: [] });
    expect(await repository.consentStatus()).toBe("given");
  });

  it("reports a damaged count", async () => {
    await repository.addUsage(usage);
    const [key = ""] = await stateKeys();
    await putRaw("state", key, { schemaVersion: 1, count: "many" });

    expect(await repository.readUsage()).toEqual({ status: "unreadable" });
  });
});

describe("records of another version", () => {
  const schema = z.object({ name: z.string(), addedLater: z.number().default(3) });

  it("an older record gets the fields that were added later", () => {
    expect(parseRecord(schema, { schemaVersion: 1, name: "a" })).toEqual({
      status: "ok",
      value: { name: "a", addedLater: 3 },
    });
  });

  it("a newer record is readable after a rollback: unknown fields are ignored", async () => {
    await putRaw("state", "consent", { ...consent, schemaVersion: 2, region: "eu" });

    expect(await repository.readConsent()).toEqual({ status: "ok", value: consent });
  });

  it.each([undefined, 0, 1.5, "1"])("the version %j is unreadable", (schemaVersion) => {
    expect(parseRecord(schema, { schemaVersion, name: "a" })).toEqual({ status: "unreadable" });
  });

  it("no record is missing, not unreadable", () => {
    expect(parseRecord(schema, undefined)).toEqual({ status: "missing" });
  });
});

describe("an unreadable record is never replaced by a guess", () => {
  it.each([
    ["settings", () => repository.updateSettings({ mode: "in-page" })],
    ["activation", () => repository.updateActivation({ activatedWithin24h: "yes" })],
  ] as const)("changing the %s fails", async (key, write) => {
    await putRaw("state", key, "damaged");

    await expect(write()).rejects.toThrow(StorageError);

    expect(await rawRecords("state")).toEqual({ [key]: "damaged" });
    expect(onWrite).not.toHaveBeenCalled();
  });

  it("an install event leaves a damaged activation record alone", async () => {
    await putRaw("state", "activation", "damaged");

    await repository.recordInstall(AT);

    expect(await rawRecords("state")).toEqual({ activation: "damaged" });
    expect(onWrite).not.toHaveBeenCalled();
  });

  it("a usage count", async () => {
    await repository.addUsage(usage);
    const [key = ""] = await stateKeys();
    await putRaw("state", key, "damaged");

    await expect(repository.addUsage(usage)).rejects.toThrow(StorageError);
  });

  it("but deleting it works", async () => {
    await putRaw("state", "settings", "damaged");
    await repository.deleteSettings();

    expect(await repository.readSettings()).toEqual({ status: "missing" });
  });
});

describe("the change signal", () => {
  it("follows every write, after the data can be read", async () => {
    const seen: string[] = [];
    const watched = createStateRepository({
      onWrite: async () => void seen.push(await repository.consentStatus()),
    });

    await watched.saveConsent(consent);
    await watched.deleteConsent();

    expect(seen).toEqual(["given", "missing"]);
  });

  it("is sent once for each kind of write", async () => {
    const writes = [
      () => repository.updateSettings(settings),
      () => repository.deleteSettings(),
      () => repository.saveProvider(provider),
      () => repository.saveTrial(provider),
      () => repository.deleteProvider("compatible"),
      () => repository.saveConsent(consent),
      () => repository.deleteConsent(),
      () => repository.recordInstall(AT),
      () => repository.updateActivation({ installedAt: null }),
      () => repository.addUsage(usage),
      () => repository.deleteUsage(),
    ];
    for (const [index, write] of writes.entries()) {
      await write();
      expect(onWrite).toHaveBeenCalledTimes(index + 1);
    }
  });

  it("counts have a signal of their own, which runs after they can be read", async () => {
    const onCount = vi.fn(async () => void (await repository.readUsage()));
    const counting = createStateRepository({ onWrite, onCount });
    await counting.saveConsent(consent);
    await counting.recordInstall(AT);
    await counting.addUsage(usage);
    await counting.addUsageIfAgreed(usage);
    await counting.settleActivation(() => "yes");
    expect(onWrite).toHaveBeenCalledTimes(1);
    expect(onCount).toHaveBeenCalledTimes(4);
  });

  it("is not sent for a write that failed", async () => {
    breakDatabase("QuotaExceededError");

    await expect(repository.saveConsent(consent)).rejects.toThrow(StorageError);
    expect(onWrite).not.toHaveBeenCalled();
  });
});

describe("the database", () => {
  it("has exactly the stores of the list", async () => {
    await repository.saveConsent(consent);

    expect(DATABASE_NAME).toBe("luddy");
    expect(await storeNamesInDatabase()).toEqual(Object.keys(STORES).sort());
  });

  it("holds only kinds of records that are in the list", async () => {
    await repository.updateSettings(settings);
    await repository.saveProvider(provider);
    await repository.saveTrial(provider);
    await repository.saveConsent(consent);
    await repository.recordInstall(AT);
    await repository.addUsage(usage);

    const kinds = (await stateKeys()).map((key) => key.split(":")[0]);

    expect(kinds.sort()).toEqual([...STORES.state].sort());
  });

  it("gets its stores also if something else created it empty", async () => {
    expect(await storeNamesInDatabase()).toEqual([]);

    await repository.saveConsent(consent);

    expect(await repository.consentStatus()).toBe("given");
  });

  it("undoes the whole change if a later part of it fails", async () => {
    const change = inStore("state", "readwrite", async (store) => {
      await store.put("first", recordKey("consent"));
      throw new StorageError("InvalidStateError");
    });

    await expect(change).rejects.toThrow(StorageError);
    expect(await stateKeys()).toEqual([]);
  });

  it("says nothing about the data in an error", async () => {
    const change = putRaw("state", "consent", { text: "made-up text", work: () => 1 });

    const error: unknown = await change.catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(StorageError);
    expect(String(error)).not.toMatch(/made-up|=>/);
    expect((error as Error).cause).toBeUndefined();
  });
});

describe("waiting for the disk", () => {
  const durabilities = async (write: () => Promise<void>) => {
    await repository.saveConsent(consent);
    const transaction = vi.spyOn(IDBDatabase.prototype, "transaction");
    await write();
    const used = transaction.mock.calls
      .filter(([, mode]) => mode === "readwrite")
      .map(([, , options]) => options?.durability);
    transaction.mockRestore();
    return used;
  };

  it.each([
    ["a consent", () => repository.saveConsent(consent)],
    ["a withdrawn consent", () => repository.deleteConsent()],
    ["a setting", () => repository.updateSettings(settings)],
    ["a provider", () => repository.saveProvider(provider)],
    ["deleted counts", () => repository.deleteUsage()],
  ])("%s is on the disk before Luddy goes on, also after a power cut", async (_name, write) => {
    expect(await durabilities(write)).toEqual(["strict"]);
  });

  it.each([
    ["counts", () => repository.addUsage(usage)],
    ["counts that need consent", () => repository.addUsageIfAgreed(usage)],
  ])("%s wait for nothing, because the next request would wait too (NR-003)", async (_n, write) => {
    expect(await durabilities(write)).toEqual(["relaxed"]);
  });
});
