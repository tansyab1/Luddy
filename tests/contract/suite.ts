/**
 * What every provider adapter must do (AC-019a), against the mock in the provider's own format. The
 * adapter runs with the real guarded fetch; only the host is exchanged for the mock's.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { hasOwnSearch } from "@/features/providers/domain/destination";
import { answerFormat, type CallContext, readAnswer } from "@/features/providers/domain/provider";
import type { ProviderFactory } from "@/features/providers/infrastructure/provider-call";
import { AppFailure, appError, type ErrorCode, type ProviderType } from "@/shared/messaging/errors";
import { createGuardedFetch, type Transport } from "@/shared/net/guarded-fetch";
import type { LoggedRequest, MockProvider } from "../mock-provider/server";
import { startMockProvider } from "../mock-provider/server";

export const KEY = "made-up-words-for-a-test-wxyz";
export const PRIVATE_TEXT = "made-up private text";
export const answerSchema = z.strictObject({ text: z.string() });
export const REQUEST = {
  instructions: "Made-up instructions.",
  input: PRIVATE_TEXT,
  answer: answerFormat("made_up_answer", answerSchema),
};

type Subject = Readonly<{
  provider: ProviderType;
  create: ProviderFactory;
  /** Where the adapter must send, and nowhere else. */
  origin: string;
  /** The errors of this provider's column in architecture §7.3 that an answer can carry. */
  errors: readonly ErrorCode[];
  /** What a body must and must not hold. */
  checkBody: (body: Record<string, unknown>) => void;
}>;

const hasAccess = vi.fn<(origin: string) => Promise<boolean>>();
const isOnline = vi.fn<() => boolean>();
/** Gets each origin that a key was asked for, and gives the key. */
const keyFor = vi.fn<(origin: string) => string>();

export function describeProvider({ provider, create, origin, errors, checkBody }: Subject): void {
  let mock: MockProvider;
  const toMock: Transport = (url, init) => {
    expect(new URL(url).origin).toBe(origin);
    return fetch(url.replace(origin, mock.httpOrigin), init);
  };
  const adapterWith = (transport = toMock) =>
    create({ fetch: createGuardedFetch(transport), hasAccess, isOnline });
  const contextWith = (signal = new AbortController().signal): CallContext => ({
    model: "made-up-model",
    baseUrl: origin,
    signal,
    withKey: (forOrigin, work) => work(keyFor(forOrigin)),
  });
  const generate = (signal?: AbortSignal, transport?: Transport) =>
    adapterWith(transport).generate(REQUEST, contextWith(signal));
  /** The one request that was sent. */
  const onlyRequest = (): LoggedRequest => {
    const requests = mock.requests();
    expect(requests).toHaveLength(1);
    return requests[0]!;
  };
  const failureOf = async (work: Promise<unknown>) => {
    const error: unknown = await work.then(
      () => null,
      (reason: unknown) => reason,
    );
    if (!(error instanceof AppFailure)) throw new Error("expected an AppFailure", { cause: error });
    expect(appError.parse(error.error)).toMatchObject({ provider });
    expect(JSON.stringify([error, error.message])).not.toMatch(/made-up|made up/i);
    return error.error;
  };

  beforeAll(async () => {
    mock = await startMockProvider();
  });
  afterAll(() => mock.stop());
  beforeEach(() => {
    mock.clear();
    mock.use({ kind: "success", content: { text: "fine" } });
    hasAccess.mockReset().mockResolvedValue(true);
    isOnline.mockReset().mockReturnValue(true);
    keyFor.mockReset().mockReturnValue(KEY);
  });

  it(`${provider}: says the same about its own search as the destination line`, () => {
    expect(adapterWith().capabilities.nativeSearch).toBe(hasOwnSearch(provider));
  });

  describe(`${provider}: an answer`, () => {
    it("comes back whole, in the schema that was asked for, after one request", async () => {
      const { text } = await generate();

      expect(readAnswer(provider, text, answerSchema)).toEqual({ text: "fine" });
      const { body } = onlyRequest();
      expect(JSON.stringify(body)).toContain(PRIVATE_TEXT);
      expect(JSON.stringify(body)).toContain("made-up-model");
      expect(JSON.stringify(body)).not.toContain(KEY);
      checkBody(body as Record<string, unknown>);
    });

    it("may start late", async () => {
      mock.use({ kind: "slow", delayMs: 300, content: { text: "fine" } });

      expect((await generate()).text).toBe('{"text":"fine"}');
      onlyRequest();
    });

    it("that is no JSON is E9", async () => {
      mock.use({ kind: "bad-json" });
      const { text } = await generate();

      expect(() => readAnswer(provider, text, answerSchema)).toThrow("E9: not_json");
      onlyRequest();
    });

    it.each([
      ["was cut off", "cut-off", "E9"],
      ["is a refusal", "refusal", "E10"],
      ["breaks in the middle", "broken-stream", "E9"],
      ["is too large", "too-large", "E9"],
    ] as const)("that %s is no answer: %s, %s", async (_name, kind, code) => {
      mock.use({ kind });

      expect((await failureOf(generate())).code).toBe(code);
      onlyRequest();
    });
  });

  describe(`${provider}: errors`, () => {
    it.each(errors)("%s is recognised, without the provider's text", async (code) => {
      mock.use({ kind: "error", code });

      expect((await failureOf(generate())).code).toBe(code);
      onlyRequest();
    });

    it("a redirect is not followed", async () => {
      mock.use({ kind: "redirect" });

      expect((await failureOf(generate())).code).toBe("E6");
      onlyRequest();
    });

    it.each([
      [true, "E6"],
      [false, "E5"],
    ])("no connection, with a network: %s, is %s", async (hasNetwork, code) => {
      isOnline.mockReturnValue(hasNetwork);
      const transport = vi.fn<Transport>().mockRejectedValue(new TypeError(PRIVATE_TEXT));

      expect((await failureOf(generate(undefined, transport))).code).toBe(code);
      expect(transport).toHaveBeenCalledOnce();
    });

    it("without access from Chrome it is E13, and neither key nor text is used", async () => {
      hasAccess.mockResolvedValue(false);

      expect((await failureOf(generate())).code).toBe("E13");
      expect(hasAccess).toHaveBeenCalledExactlyOnceWith(origin);
      expect(keyFor).not.toHaveBeenCalled();
      expect(mock.requests()).toEqual([]);
    });
  });

  describe(`${provider}: the key`, () => {
    it("is asked for with the origin that the request goes to", async () => {
      await generate();

      expect(keyFor).toHaveBeenCalledExactlyOnceWith(origin);
      expect(Object.values(onlyRequest().headers)).toContain("(hidden)");
    });

    it("that no header can carry is E1, and nothing is sent", async () => {
      keyFor.mockReturnValue("made-up\nkey");

      expect((await failureOf(generate())).code).toBe("E1");
      expect(mock.requests()).toEqual([]);
    });
  });

  describe(`${provider}: stopping`, () => {
    it.each(["never", "endless"] as const)("cancel closes the connection: %s", async (kind) => {
      mock.use({ kind });
      const controller = new AbortController();
      const work = generate(controller.signal);
      await vi.waitFor(() => expect(mock.requests()).toHaveLength(1));
      controller.abort();

      await expect(work).rejects.toMatchObject({ name: "NetworkFailure", reason: "aborted" });
      await vi.waitFor(() => expect(onlyRequest().end).toBe("closed-by-client"));
    });

    it.each(["never", "endless"] as const)("the time limit is E4: %s", async (kind) => {
      mock.use({ kind });
      const controller = new AbortController();
      const work = generate(controller.signal);
      await vi.waitFor(() => expect(mock.requests()).toHaveLength(1));
      controller.abort(new AppFailure({ code: "E4", reason: "time_limit" }));

      expect(await failureOf(work)).toEqual({ code: "E4", reason: "time_limit", provider });
      onlyRequest();
    });
  });

  describe(`${provider}: the connection test`, () => {
    it("sends one short request without any text of the user", async () => {
      mock.use({ kind: "success", content: { ok: true } });
      await adapterWith().test(contextWith());

      const { body } = onlyRequest();
      expect(JSON.stringify(body)).not.toContain(PRIVATE_TEXT);
      checkBody(body as Record<string, unknown>);
    });

    it("fails if the model does not answer as asked", async () => {
      expect((await failureOf(adapterWith().test(contextWith()))).code).toBe("E9");
    });
  });
}
