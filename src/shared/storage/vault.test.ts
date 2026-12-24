import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  breakDatabase,
  putRaw,
  rawRecords,
  useEmptyDatabase,
} from "../../../tests/setup/indexed-db";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import type { VoiceProfile } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import { NetworkFailure } from "@/shared/net/network-failure";
import { StorageError } from "./database";
import { createVault, VaultError } from "./vault";

// Made up. Ordinary words, so that no scanner takes them for a real key.
const KEY = "made-up-words-for-a-test-wxyz";
const OTHER_KEY = "other-made-up-words-1234";
const OPENAI = "https://api.openai.invalid";
const ELSEWHERE = "https://elsewhere.invalid";
const ID = "provider:openai";
const RECORD = "secret:provider:openai";
const voice: VoiceProfile = {
  tone: "warm",
  expertise: "Made-up expertise",
  language: "fr",
  avoidPhrases: ["game changer"],
  samples: ["مرحبا 你好, a made-up sample."],
};

const onWrite = vi.fn(() => Promise.resolve());
let session = createFakeSessionArea();
let vault = createVault({ session: session.area, onWrite });

const stored = { value: KEY, origin: OPENAI, keyMode: "stored" } as const;
const forSession = { ...stored, keyMode: "session" } as const;
const readKey = (id: Parameters<typeof vault.withSecret>[0] = ID, origin = OPENAI) =>
  vault.withSecret(id, origin, (secret) => Promise.resolve(secret));
const secretRecord = async () =>
  (await rawRecords("vault"))[RECORD] as Record<string, unknown> & {
    iv: Uint8Array;
    ciphertext: Uint8Array;
  };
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

describe("a stored key", () => {
  it("comes back unchanged for its own destination", async () => {
    await vault.putSecret(ID, stored);

    expect(await readKey()).toBe(KEY);
  });

  it("is still there after the worker started again", async () => {
    await vault.putSecret(ID, stored);
    vault = createVault({ session: session.area, onWrite });

    expect(await readKey()).toBe(KEY);
  });

  it("is on disk only in encrypted form, and not in the session", async () => {
    await vault.putSecret(ID, stored);

    expect(await onDisk()).not.toContain(KEY);
    expect((await secretRecord()).ciphertext.byteLength).toBeGreaterThan(KEY.length);
    expect(session.contents()).toEqual({});
  });

  it("gets a new 96-bit IV with each write", async () => {
    await vault.putSecret(ID, stored);
    const first = await secretRecord();
    await vault.putSecret(ID, stored);
    const second = await secretRecord();

    expect(first.iv.byteLength).toBe(12);
    expect(second.iv).not.toEqual(first.iv);
    expect(second.ciphertext).not.toEqual(first.ciphertext);
  });

  it("is replaced by a new one", async () => {
    await vault.putSecret(ID, stored);
    await vault.putSecret(ID, { ...stored, value: OTHER_KEY });

    expect(await readKey()).toBe(OTHER_KEY);
  });

  it("can be used by several keys that are saved at the same moment", async () => {
    await Promise.all([
      vault.putSecret(ID, stored),
      vault.putSecret("search:tavily", { ...stored, value: OTHER_KEY }),
    ]);

    expect(await readKey()).toBe(KEY);
    expect(await readKey("search:tavily")).toBe(OTHER_KEY);
  });
});

describe("the vault's own key", () => {
  it("is AES-GCM 256 and cannot be exported", async () => {
    await vault.putSecret(ID, stored);
    const { "vault-key": record } = await rawRecords("vault");
    const { key } = record as { key: CryptoKey };

    expect(key.algorithm).toEqual({ name: "AES-GCM", length: 256 });
    expect(key.extractable).toBe(false);
    await expect(crypto.subtle.exportKey("raw", key)).rejects.toThrow();
    await expect(crypto.subtle.exportKey("jwk", key)).rejects.toThrow();
  });

  it("is made only once, even if two workers write at the same moment", async () => {
    const other = createVault({ session: session.area, onWrite });

    await Promise.all([
      vault.putSecret(ID, stored),
      other.putSecret("search:tavily", { ...stored, value: OTHER_KEY }),
    ]);

    expect(await readKey()).toBe(KEY);
    expect(await readKey("search:tavily")).toBe(OTHER_KEY);
  });

  it("stays the same for later writes", async () => {
    await vault.putSecret(ID, stored);
    await vault.putVoice(voice);

    expect(await readKey()).toBe(KEY);
    expect(await vault.getVoice()).toEqual({ status: "ok", value: voice });
  });

  it.each([
    ["lost", undefined],
    ["replaced by text", { schemaVersion: 1, key: "not a key" }],
  ])("if it is %s, old keys are damaged and a new one can be saved", async (_name, record) => {
    await vault.putSecret(ID, stored);
    await putRaw("vault", "vault-key", record);

    expect(await vault.describeSecret(ID)).toMatchObject({ status: "damaged" });
    await vault.putSecret(ID, stored);
    expect(await readKey()).toBe(KEY);
  });

  it("is not used if it could be exported", async () => {
    const exportable = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
      "encrypt",
      "decrypt",
    ]);
    await putRaw("vault", "vault-key", { schemaVersion: 1, key: exportable });

    await vault.putSecret(ID, stored);

    const { "vault-key": record } = await rawRecords("vault");
    expect((record as { key: CryptoKey }).key.extractable).toBe(false);
  });
});

describe("a key goes only to its own destination", () => {
  it.each([
    ELSEWHERE,
    "http://api.openai.invalid",
    "https://api.openai.invalid:8443",
    `${OPENAI}/`,
    `${OPENAI}.elsewhere.invalid`,
    "",
  ])("refuses %j", async (origin) => {
    await vault.putSecret(ID, stored);
    const use = vi.fn();

    await expect(vault.withSecret(ID, origin, use)).rejects.toMatchObject({
      reason: "wrong_origin",
    });
    expect(use).not.toHaveBeenCalled();
  });

  it("refuses another destination for a session key too", async () => {
    await vault.putSecret(ID, forSession);

    await expect(readKey(ID, ELSEWHERE)).rejects.toMatchObject({ reason: "wrong_origin" });
  });

  it.each([`${OPENAI}/v1`, "api.openai.invalid", "null", "HTTPS://API.OPENAI.INVALID"])(
    "does not save a key for %j, which is not an origin",
    async (origin) => {
      await expect(vault.putSecret(ID, { ...stored, origin })).rejects.toMatchObject({
        reason: "wrong_origin",
      });
      expect(await rawRecords("vault")).toEqual({});
    },
  );
});

describe("a changed record does not decrypt", () => {
  const changed = async (change: object) => {
    await vault.putSecret(ID, stored);
    await putRaw("vault", RECORD, { ...(await secretRecord()), ...change });
  };

  it("origin", async () => {
    await changed({ origin: ELSEWHERE });

    await expect(readKey(ID, ELSEWHERE)).rejects.toMatchObject({ reason: "damaged" });
    await expect(readKey(ID, OPENAI)).rejects.toMatchObject({ reason: "wrong_origin" });
  });

  it("key mode", async () => {
    await changed({ keyMode: "session" });

    await expect(readKey()).rejects.toMatchObject({ reason: "gone" });
  });

  it("key mode: it is part of what is authenticated", async () => {
    await vault.putSecret(ID, stored);
    const { "vault-key": record } = await rawRecords("vault");
    const { key } = record as { key: CryptoKey };
    const { iv, ciphertext } = await secretRecord();
    const decryptAs = async (keyMode: string) => {
      const names = ["luddy", "secret", ID, OPENAI, keyMode, "wxyz"];
      const additionalData = new TextEncoder().encode(JSON.stringify(names));
      const algorithm = { name: "AES-GCM", iv: new Uint8Array(iv), additionalData };
      return crypto.subtle.decrypt(algorithm, key, new Uint8Array(ciphertext));
    };

    expect(new TextDecoder().decode(await decryptAs("stored"))).toBe(KEY);
    await expect(decryptAs("session")).rejects.toThrow();
  });

  it("last four characters", async () => {
    await changed({ last4: "0000" });

    await expect(readKey()).rejects.toMatchObject({ reason: "damaged" });
  });

  it("ID: a record that was moved to another provider", async () => {
    await vault.putSecret(ID, stored);
    await putRaw("vault", "secret:provider:compatible", {
      ...(await secretRecord()),
      id: "provider:compatible",
    });

    await expect(readKey("provider:compatible")).rejects.toMatchObject({ reason: "damaged" });
  });

  it("ciphertext", async () => {
    await vault.putSecret(ID, stored);
    const record = await secretRecord();
    const ciphertext = record.ciphertext.map((byte, index) => (index === 0 ? byte ^ 1 : byte));
    await putRaw("vault", RECORD, { ...record, ciphertext });

    await expect(readKey()).rejects.toMatchObject({ reason: "damaged" });
    expect(await vault.describeSecret(ID)).toEqual({
      id: ID,
      status: "damaged",
      keyMode: "stored",
      last4: "wxyz",
    });
  });

  it("no record at all, only rubbish", async () => {
    await putRaw("vault", RECORD, "rubbish");

    await expect(readKey()).rejects.toMatchObject({ reason: "damaged" });
    expect(await vault.describeSecret(ID)).toEqual({
      id: ID,
      status: "damaged",
      keyMode: "stored",
      last4: "",
    });
  });
});

describe("a key for this session only", () => {
  it("works, and no part of it is in IndexedDB", async () => {
    await vault.putSecret(ID, forSession);

    expect(await readKey()).toBe(KEY);
    expect(await rawRecords("vault")).toEqual({
      [RECORD]: { schemaVersion: 1, id: ID, origin: OPENAI, keyMode: "session" },
    });
  });

  it("is gone after Chrome was closed, and Luddy can say so", async () => {
    await vault.putSecret(ID, forSession);
    expect(await vault.describeSecret(ID)).toEqual({
      id: ID,
      status: "ok",
      keyMode: "session",
      last4: "wxyz",
    });

    session.clear();

    expect(await vault.describeSecret(ID)).toEqual({
      id: ID,
      status: "gone",
      keyMode: "session",
      last4: "",
    });
    await expect(readKey()).rejects.toMatchObject({ reason: "gone" });
  });

  it("removes the stored form of an earlier key, and the other way round", async () => {
    await vault.putSecret(ID, stored);
    await vault.putSecret(ID, forSession);
    expect(await secretRecord()).not.toHaveProperty("ciphertext");

    await vault.putSecret(ID, stored);
    expect(session.contents()).toEqual({});
    expect(await readKey()).toBe(KEY);
  });

  it("is damaged if the session holds something else", async () => {
    await vault.putSecret(ID, forSession);
    await session.area.set({ [RECORD]: { value: 1 } });

    expect(await vault.describeSecret(ID)).toMatchObject({ status: "damaged", keyMode: "session" });
  });

  it("is damaged if the session copy belongs to another destination", async () => {
    await vault.putSecret(ID, forSession);
    await session.area.set({ [RECORD]: { origin: ELSEWHERE, value: KEY } });

    await expect(readKey()).rejects.toMatchObject({ reason: "damaged" });
  });
});

describe("describeSecret and deleteSecret", () => {
  it("shows the last four characters and nothing more of the key", async () => {
    await vault.putSecret(ID, stored);

    expect(await vault.describeSecret(ID)).toEqual({
      id: ID,
      status: "ok",
      keyMode: "stored",
      last4: "wxyz",
    });
  });

  it("does not show a short key in full", async () => {
    await vault.putSecret(ID, { ...stored, value: "abcdefg" });

    expect(await vault.describeSecret(ID)).toMatchObject({ status: "ok", last4: "" });
  });

  it("no key is null, and using it is refused", async () => {
    expect(await vault.describeSecret(ID)).toBeNull();
    await expect(readKey()).rejects.toMatchObject({ reason: "missing" });
  });

  it.each([stored, forSession])("deletes a key everywhere: $keyMode", async (secret) => {
    await vault.putSecret(ID, secret);
    await vault.putSecret("search:tavily", secret);

    await vault.deleteSecret(ID);

    expect(await vault.describeSecret(ID)).toBeNull();
    expect(await rawRecords("vault")).not.toHaveProperty(RECORD);
    expect(session.contents()).not.toHaveProperty(RECORD);
    expect(await readKey("search:tavily")).toBe(KEY);
  });

  it("a deletion that fails in the session leaves the key visible, so it can be deleted again", async () => {
    await vault.putSecret(ID, forSession);
    const remove = () => Promise.reject(new Error("made-up failure"));
    const failing = createVault({ session: { ...session.area, remove }, onWrite });

    await expect(failing.deleteSecret(ID)).rejects.toBeInstanceOf(StorageError);

    expect(await vault.describeSecret(ID)).toMatchObject({ status: "ok", keyMode: "session" });
    await vault.deleteSecret(ID);
    expect(await vault.describeSecret(ID)).toBeNull();
    expect(session.contents()).toEqual({});
  });

  it("a deletion that fails on disk leaves no live key in the session", async () => {
    await vault.putSecret(ID, forSession);
    breakDatabase();

    await expect(vault.deleteSecret(ID)).rejects.toBeInstanceOf(StorageError);

    expect(session.contents()).toEqual({});
  });
});

describe("a key that is being tried", () => {
  const nothingElse = () => Promise.resolve();
  const tried = { ...stored, value: OTHER_KEY, origin: ELSEWHERE };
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
    await vault.keepTrial(ID, nothingElse);

    expect(await readKey(ID, ELSEWHERE)).toBe(OTHER_KEY);
    await expect(readKey()).rejects.toMatchObject({ reason: "wrong_origin" });
    expect(await vault.describeSecret(ID)).toMatchObject({ keyMode: after });
    expect(await vault.trial.describeSecret(ID)).toBeNull();
    expect(Object.keys(session.contents())).toEqual(after === "session" ? [RECORD] : []);
    expect(onWrite).toHaveBeenCalledOnce();
  });

  it("the saved key stays if there is none to keep", async () => {
    await vault.putSecret(ID, forSession);
    await vault.keepTrial(ID, nothingElse);

    expect(await readKey()).toBe(KEY);
  });

  it("one that Chrome has forgotten does not replace the saved one", async () => {
    await vault.putSecret(ID, stored);
    await vault.trial.putSecret(ID, { ...tried, keyMode: "session" });
    session.clear();
    await vault.keepTrial(ID, nothingElse);

    expect(await readKey()).toBe(KEY);
    expect(await vault.trial.describeSecret(ID)).toBeNull();
  });

  it("is not kept if the provider cannot be changed with it", async () => {
    await vault.putSecret(ID, stored);
    await vault.trial.putSecret(ID, tried);
    const failure = new StorageError("made up");

    await expect(vault.keepTrial(ID, () => Promise.reject(failure))).rejects.toBe(failure);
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

describe("writes that overlap", () => {
  /** Holds back the first `set`, as a slow store would, until the returned function is called. */
  const withSlowSet = () => {
    const { area } = session;
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    const set = vi.fn((items: Record<string, unknown>) => released.then(() => area.set(items)));
    vault = createVault({ session: { ...area, set }, onWrite });
    return { set, release };
  };
  /** Long enough for a write that waits for nothing. Too short can only hide a fault. */
  const aWhile = () => new Promise((resolve) => setTimeout(resolve, 100));

  it("a deletion during a save leaves no key behind", async () => {
    const { set, release } = withSlowSet();
    const saved = vault.putSecret(ID, forSession);
    await vi.waitFor(() => expect(set).toHaveBeenCalled());
    const deleted = vault.deleteSecret(ID);
    await aWhile();
    release();
    await Promise.all([saved, deleted]);

    expect(session.contents()).toEqual({});
    expect(await vault.describeSecret(ID)).toBeNull();
  });

  it("the later of two saves wins, on disk and in the session", async () => {
    const { set, release } = withSlowSet();
    const first = vault.putSecret(ID, forSession);
    await vi.waitFor(() => expect(set).toHaveBeenCalled());
    const second = vault.putSecret(ID, { ...stored, value: OTHER_KEY });
    await aWhile();
    release();
    await Promise.all([first, second]);

    expect(session.contents()).toEqual({});
    expect(await readKey()).toBe(OTHER_KEY);
  });

  it("a voice profile that is deleted while it is saved is gone", async () => {
    await Promise.all([vault.putVoice(voice), vault.deleteVoice()]);

    expect(await vault.getVoice()).toEqual({ status: "missing" });
  });

  it("one that fails does not hold up the next one", async () => {
    const set = vi.fn(() => Promise.reject(new Error("made up")));
    vault = createVault({ session: { ...session.area, set }, onWrite });

    const [failed, next] = await Promise.allSettled([
      vault.putSecret(ID, forSession),
      vault.putSecret("search:tavily", stored),
    ]);

    expect(failed).toMatchObject({ status: "rejected", reason: { name: "StorageError" } });
    expect(next.status).toBe("fulfilled");
    expect(await readKey("search:tavily")).toBe(KEY);
  });

  it("the signal of one write may start another", async () => {
    onWrite.mockImplementationOnce(() => vault.deleteVoice());

    await vault.putVoice(voice);

    expect(await vault.getVoice()).toEqual({ status: "missing" });
  });
});

describe("the voice profile", () => {
  it("comes back unchanged and is encrypted on disk", async () => {
    await vault.putVoice(voice);

    expect(await vault.getVoice()).toEqual({ status: "ok", value: voice });
    expect(await onDisk()).not.toMatch(/expertise|game changer|sample/);
  });

  it("is missing, then deleted", async () => {
    expect(await vault.getVoice()).toEqual({ status: "missing" });
    await vault.putVoice(voice);
    await vault.deleteVoice();
    expect(await vault.getVoice()).toEqual({ status: "missing" });
  });

  it("is reported as unreadable when it is damaged", async () => {
    await putRaw("vault", "voice", "rubbish");
    expect(await vault.getVoice()).toEqual({ status: "unreadable" });

    await vault.putVoice(voice);
    await putRaw("vault", "vault-key", undefined);
    expect(await vault.getVoice()).toEqual({ status: "unreadable" });
  });

  it("of a newer release is read as far as this one knows it", async () => {
    await vault.putVoice({ ...voice, addedLater: true } as VoiceProfile);
    expect(await vault.getVoice()).toEqual({ status: "ok", value: voice });

    await vault.putVoice({ ...voice, tone: "added-later" as "warm" });
    expect(await vault.getVoice()).toEqual({ status: "unreadable" });
  });

  it("cannot be read from the record of a key", async () => {
    await vault.putSecret(ID, stored);
    await putRaw("vault", "voice", await secretRecord());

    expect(await vault.getVoice()).toEqual({ status: "unreadable" });
  });
});

describe("errors", () => {
  const caught = (work: Promise<unknown>) =>
    work.then(
      () => null,
      (error: unknown) => error,
    );
  /** All text that a log could take from an error. */
  const textOf = (error: unknown): string =>
    error instanceof Error
      ? [String(error), error.stack, JSON.stringify(error), textOf(error.cause)].join("\n")
      : String(error);

  it("of the vault name neither the key nor the address", async () => {
    await vault.putSecret(ID, stored);

    const error = await caught(readKey(ID, `${ELSEWHERE}/?q=made-up-query`));

    expect(error).toBeInstanceOf(VaultError);
    expect(textOf(error)).not.toMatch(/made-up-query|elsewhere|made-up-words/);
  });

  it.each([
    new NetworkFailure("aborted"),
    new AppFailure({ code: "E4", reason: "made_up", provider: "openai" }),
    new StorageError("made up"),
    new VaultError("missing"),
  ])("of Luddy's own kinds pass through: $name", async (failure) => {
    await vault.putSecret(ID, stored);

    expect(await caught(vault.withSecret(ID, OPENAI, () => Promise.reject(failure)))).toBe(failure);
  });

  const withField = (error: Error, fields: object) => Object.assign(error, fields);
  const inACircle = () => {
    const cause: Record<string, unknown> = {};
    return withField(new NetworkFailure("aborted"), { cause: Object.assign(cause, { cause }) });
  };
  it("of Luddy's own kinds may refer to themselves", async () => {
    await vault.putSecret(ID, stored);
    const failure = inACircle();

    expect(await caught(vault.withSecret(ID, OPENAI, () => Promise.reject(failure)))).toBe(failure);
  });

  it.each<[string, (key: string) => unknown]>([
    ["an unknown error, even without the key", () => new Error("a failure without the key")],
    ["its message", (key) => new Error(`invalid header: Bearer ${key}`)],
    ["its cause", (key) => new Error("failed", { cause: new Error(key) })],
    ["a plain text", (key) => `Bearer ${key}`],
    ["a plain object", (key) => ({ headers: { authorization: `Bearer ${key}` } })],
    ["a field of its own", (key) => withField(new Error("failed"), { config: { key } })],
    ["a list of errors", (key) => new AggregateError([new Error(key)], "failed")],
    ["nothing", () => undefined],
    ["the message of a safe kind", (key) => new StorageError(key)],
    ["the cause of a safe kind", (key) => withField(new NetworkFailure("aborted"), { cause: key })],
    [
      "a field of a safe kind",
      (key) => withField(new NetworkFailure("aborted"), { sent: [{ key }] }),
    ],
    [
      "the name of a field of a safe kind",
      (key) => withField(new NetworkFailure("aborted"), { [key]: 1 }),
    ],
    [
      "a list of errors inside a safe kind",
      (key) =>
        withField(new NetworkFailure("aborted"), {
          cause: new AggregateError([new Error(key)], "failed"),
        }),
    ],
    [
      "an object inside a safe kind that does not show what it holds",
      (key) =>
        withField(new NetworkFailure("aborted"), {
          headers: new Headers({ authorization: `Bearer ${key}` }),
        }),
    ],
  ])("of the caller are replaced: %s", async (_name, failure) => {
    await vault.putSecret(ID, stored);
    const use = (key: string) => Promise.reject(failure(key) as Error);

    const error = await caught(vault.withSecret(ID, OPENAI, use));

    expect(error).toMatchObject({ name: "VaultError", reason: "work_failed" });
    expect(textOf(error)).not.toContain(KEY);
  });

  it("a store that fails is not reported as a damaged key", async () => {
    await vault.putSecret(ID, stored);
    breakDatabase();

    await expect(vault.describeSecret(ID)).rejects.toThrow(StorageError);
    await expect(readKey()).rejects.toThrow(StorageError);
    await expect(vault.getVoice()).rejects.toThrow(StorageError);
  });

  it("a session store that fails keeps its text to itself", async () => {
    session.break();

    const error = await caught(vault.putSecret(ID, forSession));

    expect(error).toBeInstanceOf(StorageError);
    expect(textOf(error)).not.toContain("made-up text");
  });
});

describe("the change signal", () => {
  it("follows every write, and no failed one", async () => {
    const writes = [
      () => vault.putSecret(ID, stored),
      () => vault.putSecret(ID, forSession),
      () => vault.deleteSecret(ID),
      () => vault.putVoice(voice),
      () => vault.deleteVoice(),
    ];
    for (const [index, write] of writes.entries()) {
      await write();
      expect(onWrite).toHaveBeenCalledTimes(index + 1);
    }

    breakDatabase();
    await expect(vault.putSecret(ID, stored)).rejects.toThrow(StorageError);
    expect(onWrite).toHaveBeenCalledTimes(writes.length);
  });
});
