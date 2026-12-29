import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useWorkerData } from "./use-state";

const listeners = new Set<(message: unknown) => void>();
const sendMessage = vi.fn<(message: object) => Promise<unknown>>();
const say = (message: unknown) => act(() => listeners.forEach((listener) => listener(message)));
const changed = { v: 1, type: "state.changed" };
const answer = (consent: string) => ({ v: 1, ok: true, data: { consent } });
const error = { code: "E9", reason: "settings_unreadable" };

beforeEach(() => {
  listeners.clear();
  sendMessage.mockReset().mockResolvedValue(answer("missing"));
  vi.stubGlobal("chrome", {
    runtime: {
      sendMessage,
      onMessage: {
        addListener: (listener: () => void) => listeners.add(listener),
        removeListener: (listener: () => void) => listeners.delete(listener),
      },
    },
  });
});

const renderState = () => renderHook(() => useWorkerData("state.get", {}));

describe("useWorkerData", () => {
  it("is loading, then has the answer", async () => {
    const { result } = renderState();
    expect(result.current.status).toBe("loading");

    await waitFor(() =>
      expect(result.current).toMatchObject({ status: "ready", data: { consent: "missing" } }),
    );
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ v: 1, type: "state.get" });
  });

  it("asks again after state.changed, and shows the old answer until then", async () => {
    const { result } = renderState();
    await waitFor(() => expect(result.current.status).toBe("ready"));
    sendMessage.mockResolvedValue(answer("given"));
    say(changed);

    expect(result.current).toMatchObject({ status: "ready", data: { consent: "missing" } });
    await waitFor(() => expect(result.current).toMatchObject({ data: { consent: "given" } }));
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it("another message changes nothing", async () => {
    const { result } = renderState();
    await waitFor(() => expect(result.current.status).toBe("ready"));
    say({ v: 1, type: "something.else" });

    expect(sendMessage).toHaveBeenCalledOnce();
  });

  it("gives the error, and asks again when told to", async () => {
    sendMessage.mockResolvedValue({ v: 1, ok: false, error });
    const { result } = renderState();
    await waitFor(() =>
      expect(result.current).toMatchObject({ status: "error", error, last: null }),
    );
    sendMessage.mockResolvedValue(answer("given"));
    act(() => result.current.askAgain());

    await waitFor(() => expect(result.current.status).toBe("ready"));
  });

  it("keeps the last good answer beside an error, as long as the errors last", async () => {
    const { result } = renderState();
    await waitFor(() => expect(result.current.status).toBe("ready"));
    sendMessage.mockResolvedValue({ v: 1, ok: false, error });
    say(changed);
    const last = { consent: "missing" };
    await waitFor(() => expect(result.current).toMatchObject({ status: "error", last }));
    say(changed);
    await act(() => Promise.resolve());

    expect(result.current).toMatchObject({ status: "error", error, last });
  });

  it("an answer that is overtaken by a later one is not used", async () => {
    let finishFirst = (answer: unknown): unknown => answer;
    sendMessage.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)));
    const { result } = renderState();
    sendMessage.mockResolvedValue(answer("given"));
    say(changed);
    await waitFor(() => expect(result.current).toMatchObject({ data: { consent: "given" } }));
    await act(() => Promise.resolve(finishFirst(answer("missing"))));

    expect(result.current).toMatchObject({ data: { consent: "given" } });
  });

  it("stops listening when the screen goes away", async () => {
    const { result, unmount } = renderState();
    await waitFor(() => expect(result.current.status).toBe("ready"));
    unmount();

    expect(listeners.size).toBe(0);
  });
});
