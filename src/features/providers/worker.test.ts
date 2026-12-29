/** The adapter with the real vault: the two places that handle a key, together. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { useEmptyDatabase } from "../../../tests/setup/indexed-db";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import { AppFailure } from "@/shared/messaging/errors";
import { createGuardedFetch, type Transport } from "@/shared/net/guarded-fetch";
import { StorageError } from "@/shared/storage/database";
import { createVault } from "@/shared/storage/vault";
import { answerFormat } from "./domain/provider";
import { openai } from "./infrastructure/openai";
import { keyForTest, lendKey } from "./worker";

const KEY = "made-up-words-for-a-test-wxyz";
const OPENAI = "https://api.openai.com";
const request = {
  instructions: "Made-up instructions.",
  input: "made-up text",
  answer: answerFormat("made_up", z.strictObject({ text: z.string() })),
};

let vault = createVault({
  session: createFakeSessionArea().area,
  onWrite: () => Promise.resolve(),
});
const transport = vi.fn<Transport>();

const generate = (signal = new AbortController().signal) =>
  openai({
    fetch: createGuardedFetch(transport),
    hasAccess: () => Promise.resolve(true),
    isOnline: () => true,
  }).generate(request, {
    model: "made-up-model",
    baseUrl: OPENAI,
    signal,
    withKey: lendKey(vault, "openai"),
    modelFact: "unknown",
    jsonMode: null,
  });
const save = (origin: string) =>
  vault.putSecret("provider:openai", { value: KEY, origin, keyMode: "stored" });
/** A provider that never answers. As in Chrome, stopping it fails with the reason of the signal. */
const neverAnswer: Transport = (_url, { signal }) =>
  new Promise((_, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason as Error), { once: true });
  });

beforeEach(() => {
  useEmptyDatabase();
  vault = createVault({ session: createFakeSessionArea().area, onWrite: () => Promise.resolve() });
  transport.mockReset().mockImplementation(neverAnswer);
});

describe("no saved key", () => {
  const borrow = (provider: "openai" | "compatible") =>
    lendKey(vault, provider)(OPENAI, (key) => Promise.resolve(`got "${key}"`));

  it("is E1 where a key is needed", async () => {
    await expect(borrow("openai")).rejects.toMatchObject({
      error: { code: "E1", reason: "key_missing" },
    });
  });

  it("is an empty key for a custom endpoint, where it is optional", async () => {
    expect(await borrow("compatible")).toBe('got ""');
  });

  it("a key for another address is not optional", async () => {
    await vault.putSecret("provider:compatible", {
      value: KEY,
      origin: "https://a.invalid",
      keyMode: "stored",
    });

    await expect(borrow("compatible")).rejects.toMatchObject({
      error: { code: "E1", reason: "key_wrong_origin" },
    });
  });
});

describe("a saved key", () => {
  it("goes to the origin that it was saved for", async () => {
    await save(OPENAI);
    transport.mockResolvedValue(new Response(null, { status: 401 }));

    await expect(generate()).rejects.toMatchObject({
      error: { code: "E1", reason: "invalid_key" },
    });
    const [url, { headers }] = transport.mock.lastCall ?? ["", {}];
    expect(new URL(url).origin).toBe(OPENAI);
    expect((headers as Headers).get("authorization")).toBe(`Bearer ${KEY}`);
  });

  it.each([
    "https://api.openai.com.example.com",
    "https://api.openai.com:8443",
    "http://localhost",
  ])("that was saved for %s goes nowhere else", async (origin) => {
    await save(origin);

    await expect(generate()).rejects.toMatchObject({
      error: { code: "E1", reason: "key_wrong_origin", provider: "openai" },
    });
    expect(transport).not.toHaveBeenCalled();
  });

  it("that is missing is E1, and nothing is sent", async () => {
    await expect(generate()).rejects.toMatchObject({
      error: { code: "E1", reason: "key_missing" },
    });
    expect(transport).not.toHaveBeenCalled();
  });
});

describe("stopping a request that has the key", () => {
  it.each([
    [
      "the time limit",
      new AppFailure({ code: "E4", reason: "time_limit" }),
      { error: { code: "E4", reason: "time_limit", provider: "openai" } },
    ],
    [
      "withdrawn consent",
      new AppFailure({ code: "policy", reason: "consent_missing" }),
      { error: { code: "policy", reason: "consent_missing" } },
    ],
    ["cancel", Symbol("cancelled"), { name: "NetworkFailure", reason: "aborted" }],
  ])("%s keeps its meaning on the way through the vault", async (_name, reason, expected) => {
    await save(OPENAI);
    const controller = new AbortController();
    const work = generate(controller.signal);
    await vi.waitFor(() => expect(transport).toHaveBeenCalled());
    controller.abort(reason);

    await expect(work).rejects.toMatchObject(expected);
  });
});

describe("lendKey", () => {
  it("turns a foreign error into E9, and leaves an error of the store as it is", async () => {
    await save(OPENAI);
    const lend = lendKey(vault, "openai");
    const stored = new StorageError("made up");

    await expect(lend(OPENAI, () => Promise.reject(new Error(KEY)))).rejects.toMatchObject({
      error: { code: "E9", reason: "key_work_failed" },
    });
    await expect(lend(OPENAI, () => Promise.reject(stored))).rejects.toBe(stored);
  });
});

describe("the key of a test", () => {
  const [A, B] = ["https://a.invalid", "https://b.invalid"];
  const ID = "provider:compatible";
  const put = (slot: "saved" | "tried", value: string, origin = A) =>
    (slot === "saved" ? vault : vault.trial).putSecret(ID, { value, origin, keyMode: "stored" });
  const lend = async (origin = A) => {
    const { withKey, revision } = keyForTest(vault)("compatible");
    const key = await withKey(origin, (one) => Promise.resolve(one));
    return { key, isTried: revision() !== null };
  };

  it("is the one that was entered last, or else the saved one", async () => {
    await put("saved", "made-up-saved");
    expect(await lend()).toEqual({ key: "made-up-saved", isTried: false });
    await put("tried", "made-up-tried");
    expect(await lend()).toEqual({ key: "made-up-tried", isTried: true });
  });

  it("is none if both belong to another address, so an endpoint without a key can be tested", async () => {
    await put("saved", "made-up-saved");
    await put("tried", "made-up-tried");

    expect(await lend(B)).toEqual({ key: "", isTried: false });
  });

  it("a request that fails with the entered key is not sent again with the saved one", async () => {
    await put("saved", "made-up-saved");
    await put("tried", "made-up-tried");
    const work = vi.fn(() => Promise.reject(new AppFailure({ code: "E1", reason: "invalid_key" })));

    await expect(keyForTest(vault)("compatible").withKey(A, work)).rejects.toMatchObject({
      error: { code: "E1", reason: "invalid_key" },
    });
    expect(work).toHaveBeenCalledExactlyOnceWith("made-up-tried");
  });
});
