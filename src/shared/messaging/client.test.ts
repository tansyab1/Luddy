import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { ask, onStateChanged } from "./client";
import type { ResponseData } from "./contracts";

const sendMessage = vi.fn<(message: object) => Promise<unknown>>();
const onMessage = { addListener: vi.fn(), removeListener: vi.fn() };

beforeEach(() => {
  sendMessage.mockReset();
  onMessage.addListener.mockReset();
  onMessage.removeListener.mockReset();
  vi.stubGlobal("chrome", { runtime: { sendMessage, onMessage } });
});

describe("ask", () => {
  it("adds the version and gives back the answer", async () => {
    const answer = { v: 1, ok: true, data: { workspace: null } };
    sendMessage.mockResolvedValue(answer);

    const given = await ask("workspace.get", { tabId: 7 });

    expect(sendMessage).toHaveBeenCalledExactlyOnceWith({
      v: 1,
      type: "workspace.get",
      tabId: 7,
    });
    expect(given).toBe(answer);
    if (given.ok) expectTypeOf(given.data).toEqualTypeOf<ResponseData<"workspace.get">>();
  });

  it.each([
    ["cannot be reached", () => Promise.reject(new Error("made up"))],
    ["does not answer", () => Promise.resolve(undefined)],
  ])("gives an error if the worker %s", async (_name, send) => {
    sendMessage.mockImplementation(send);

    expect(await ask("worker.health", {})).toEqual({
      v: 1,
      ok: false,
      error: { code: "E9", reason: "worker_unavailable" },
    });
  });

  it("gives an error after an update of Luddy, when the old page script has no access", async () => {
    vi.stubGlobal("chrome", {});

    expect(await ask("page.activate", {})).toMatchObject({ ok: false, error: { code: "E9" } });
  });
});

describe("onStateChanged", () => {
  it("calls back for the signal only, until it is stopped", () => {
    const listener = vi.fn();
    const stop = onStateChanged(listener);
    const [[receive]] = onMessage.addListener.mock.calls as [[(message: unknown) => unknown]];

    expect(receive({ v: 1, type: "state.changed" })).toBeUndefined();
    expect(listener).toHaveBeenCalledExactlyOnceWith();
    for (const other of [null, "state.changed", { type: "state.get" }]) receive(other);
    expect(listener).toHaveBeenCalledOnce();

    stop();
    expect(onMessage.removeListener).toHaveBeenCalledExactlyOnceWith(receive);
  });
});
