import { beforeEach, describe, expect, it, vi } from "vitest";
import { rawRecords, useEmptyDatabase } from "../../../tests/setup/indexed-db";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import { StorageError } from "./database";
import { createVault } from "./vault";

// Made up. Ordinary words, so that no scanner takes them for a real key.
const KEY = "made-up-words-for-a-test-wxyz";
const OTHER_KEY = "other-made-up-words-1234";
const OPENAI = "https://api.openai.invalid";
const ELSEWHERE = "https://elsewhere.invalid";
const ID = "provider:openai";
const RECORD = "secret:provider:openai";

const onWrite = vi.fn(() => Promise.resolve());
let session = createFakeSessionArea();
let vault = createVault({ session: session.area, onWrite });

const stored = { value: KEY, origin: OPENAI, keyMode: "stored" } as const;
const forSession = { ...stored, keyMode: "session" } as const;
const readKey = (id: Parameters<typeof vault.withSecret>[0] = ID, origin = OPENAI) =>
  vault.withSecret(id, origin, (secret) => Promise.resolve(secret));
/** Everything on disk as text, with bytes read as characters. */
const onDisk = async () =>
  JSON.stringify([await rawRecords("vault"), await rawRecords("state")], (_key, value: unknown) =>
    value instanceof Uint8Array ? Buffer.from(value).toString("latin1") : value,
  );

beforeEach(() => {
  useEmptyDatabase();
  session = createFakeSessionArea();
  vault = createVault({ session: session.area, onWrite });
  onWrite.mockClear();
});

describe("a key that is being tried", () => {
  const nothingElse = () => Promise.resolve();
  const tried = { ...stored, value: OTHER_KEY, origin: ELSEWHERE };
  /** Keeps what is being tried now, as a test of exactly this key would. */
  const keep = async (changeState: Parameters<typeof vault.keepTrial>[2] = nothingElse) =>
    vault.keepTrial(ID, { origin: ELSEWHERE, revision: await triedRevision() }, changeState);
  const triedRevision = () =>
    vault.trial
      .withSecret(ID, ELSEWHERE, (_secret, revision) => Promise.resolve(revision))
      .catch(() => null);
  const readTrial = () =>
    vault.trial.withSecret(ID, ELSEWHERE, (secret) => Promise.resolve(secret));

  it.each(["stored", "session"] as const)("leaves the saved one alone (%s)", async (keyMode) => {
    await vault.putSecret(ID, { ...stored, keyMode });
    await vault.trial.putSecret(ID, { ...tried, keyMode });

    expect(await readKey()).toBe(KEY);
    expect(await readTrial()).toBe(OTHER_KEY);
    expect(await onDisk()).not.toContain(OTHER_KEY);
  });

  it("goes only to its own origin", async () => {
    await vault.trial.putSecret(ID, tried);

    await expect(vault.trial.withSecret(ID, OPENAI, nothingElse)).rejects.toMatchObject({
      reason: "wrong_origin",
    });
  });

  it.each([
    ["stored", "stored"],
    ["stored", "session"],
    ["session", "stored"],
    ["session", "session"],
  ] as const)("replaces a %s key by a %s one when it is kept", async (before, after) => {
    await vault.putSecret(ID, { ...stored, keyMode: before });
    await vault.trial.putSecret(ID, { ...tried, keyMode: after });
    onWrite.mockClear();
    await keep();

    expect(await readKey(ID, ELSEWHERE)).toBe(OTHER_KEY);
    await expect(readKey()).rejects.toMatchObject({ reason: "wrong_origin" });
    expect(await vault.describeSecret(ID)).toMatchObject({ keyMode: after });
    expect(await vault.trial.describeSecret(ID)).toBeNull();
    expect(Object.keys(session.contents())).toEqual(after === "session" ? [RECORD] : []);
    expect(onWrite).toHaveBeenCalledOnce();
  });

  it("the saved key stays if there is none to keep", async () => {
    await vault.putSecret(ID, forSession);
    await vault.keepTrial(ID, { origin: OPENAI, revision: null }, nothingElse);

    expect(await readKey()).toBe(KEY);
  });

  it("one that Chrome has forgotten does not replace the saved one", async () => {
    await vault.putSecret(ID, stored);
    await vault.trial.putSecret(ID, { ...tried, keyMode: "session" });
    session.clear();
    await vault.keepTrial(ID, { origin: OPENAI, revision: null }, nothingElse);

    expect(await readKey()).toBe(KEY);
    expect(await vault.trial.describeSecret(ID)).toBeNull();
  });

  it("is not kept if the provider cannot be changed with it", async () => {
    await vault.putSecret(ID, stored);
    await vault.trial.putSecret(ID, tried);
    const failure = new StorageError("made up");

    await expect(keep(() => Promise.reject(failure))).rejects.toBe(failure);
    expect(await readKey()).toBe(KEY);
    expect(await readTrial()).toBe(OTHER_KEY);
  });

  it.each(["stored", "session"] as const)("is deleted with the saved one (%s)", async (keyMode) => {
    await vault.putSecret(ID, stored);
    await vault.trial.putSecret(ID, { ...tried, keyMode });
    await vault.deleteSecret(ID);

    expect(Object.keys(await rawRecords("vault"))).toEqual(["vault-key"]);
    expect(session.contents()).toEqual({});
  });
});

describe("a trial that changed while it was tested", () => {
  const nothingElse = vi.fn(() => Promise.resolve());
  const revisionOf = () =>
    vault.trial.withSecret(ID, OPENAI, (_secret, revision) => Promise.resolve(revision));
  beforeEach(() => nothingElse.mockClear());

  it.each(["stored", "session"] as const)(
    "is not kept: another %s key was entered, also with the same text",
    async (keyMode) => {
      await vault.putSecret(ID, stored);
      await vault.trial.putSecret(ID, { ...stored, value: OTHER_KEY, keyMode });
      const revision = await revisionOf();
      await vault.trial.putSecret(ID, { ...stored, value: OTHER_KEY, keyMode });

      await expect(vault.keepTrial(ID, { origin: OPENAI, revision }, nothingElse)).resolves.toBe(
        false,
      );
      expect(nothingElse).not.toHaveBeenCalled();
      expect(await readKey()).toBe(KEY);
      expect(await vault.trial.describeSecret(ID)).toMatchObject({ status: "ok" });
    },
  );

  it("is not kept: a key was entered while a test ran without one", async () => {
    await vault.trial.putSecret(ID, stored);

    await expect(
      vault.keepTrial(ID, { origin: OPENAI, revision: null }, nothingElse),
    ).resolves.toBe(false);
    expect(await vault.describeSecret(ID)).toBeNull();
  });

  it("is not kept: another worker replaced the key at the last moment", async () => {
    await vault.trial.putSecret(ID, forSession);
    const revision = await revisionOf();
    const { area } = session;
    const other = createVault({ session: area, onWrite });
    let isFirst = true;
    const set = async (items: Record<string, unknown>) => {
      if (isFirst) await other.trial.putSecret(ID, { ...stored, value: OTHER_KEY });
      isFirst = false;
      return area.set(items);
    };
    vault = createVault({ session: { ...area, set }, onWrite });

    await expect(vault.keepTrial(ID, { origin: OPENAI, revision }, nothingElse)).resolves.toBe(
      false,
    );
    expect(await vault.describeSecret(ID)).toBeNull();
  });
});

describe("a saved key and another address", () => {
  it("a saved key goes when its provider moves to another address without a key", async () => {
    await vault.putSecret(ID, stored);
    await vault.keepTrial(ID, { origin: ELSEWHERE, revision: null }, () => Promise.resolve());

    expect(await vault.describeSecret(ID)).toBeNull();
  });

  it("a tried key can be deleted alone", async () => {
    await vault.putSecret(ID, stored);
    await vault.trial.putSecret(ID, forSession);
    onWrite.mockClear();
    await vault.trial.deleteSecret(ID);

    expect(await vault.trial.describeSecret(ID)).toBeNull();
    expect(session.contents()).toEqual({});
    expect(await readKey()).toBe(KEY);
    expect(onWrite).toHaveBeenCalledOnce();
  });

  it("a tried key is dropped if it is for another origin, and only then", async () => {
    await vault.trial.putSecret(ID, stored);
    onWrite.mockClear();
    await vault.trial.keepOnlyFor(ID, OPENAI);
    expect(await vault.trial.describeSecret(ID)).toMatchObject({ status: "ok" });
    expect(onWrite).not.toHaveBeenCalled();

    await vault.trial.keepOnlyFor(ID, ELSEWHERE);
    expect(await vault.trial.describeSecret(ID)).toBeNull();
    expect(onWrite).toHaveBeenCalledOnce();
  });
});

describe("a session key survives a change that fails", () => {
  const change = (value: string) => ({ ...forSession, value });
  /** The session store takes `count` more writes, and then none. */
  const breakAfter = (count: number) => {
    let left = count;
    const limited =
      <Args extends unknown[]>(work: (...args: Args) => Promise<void>) =>
      (...args: Args) =>
        left-- > 0 ? work(...args) : Promise.reject(new Error("made up"));
    const { area } = session;
    const { set, remove } = area;
    vault = createVault({
      session: { ...area, set: limited(set), remove: limited(remove) },
      onWrite,
    });
  };

  it.each([0, 1, 2])("while it is replaced, after %i session writes", async (count) => {
    await vault.putSecret(ID, change(KEY));
    breakAfter(count);
    await vault.putSecret(ID, change(OTHER_KEY)).catch(() => undefined);

    // Always one whole key: the old one, or the new one.
    expect([KEY, OTHER_KEY]).toContain(await readKey());
  });

  it("while it is replaced and the disk fails", async () => {
    await vault.putSecret(ID, change(KEY));
    const put = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("made up", "QuotaExceededError");
    });
    await expect(vault.putSecret(ID, change(OTHER_KEY))).rejects.toBeInstanceOf(StorageError);
    put.mockRestore();

    expect(await readKey()).toBe(KEY);
  });

  it.each(["disk", 0, 1, 2])("while a tried one replaces it, failing at %s", async (failure) => {
    await vault.putSecret(ID, change(KEY));
    await vault.trial.putSecret(ID, change(OTHER_KEY));
    const revision = await vault.trial.withSecret(ID, OPENAI, (_secret, one) =>
      Promise.resolve(one),
    );
    if (typeof failure === "number") breakAfter(failure);
    const changeState = () =>
      failure === "disk" ? Promise.reject(new StorageError("made up")) : Promise.resolve();
    await vault.keepTrial(ID, { origin: OPENAI, revision }, changeState).catch(() => undefined);

    expect([KEY, OTHER_KEY]).toContain(await readKey());
    if (failure === "disk" || failure === 0) expect(await readKey()).toBe(KEY);
  });

  it("no replaced key stays in the session", async () => {
    await vault.putSecret(ID, change(KEY));
    await vault.putSecret(ID, change(OTHER_KEY));

    expect(JSON.stringify(session.contents())).not.toContain(KEY);
  });
});
