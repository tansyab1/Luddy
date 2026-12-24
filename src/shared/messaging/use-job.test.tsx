import { act, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePort } from "../../../tests/setup/fake-port";
import type { JobEvent } from "./contracts";
import { useJob } from "./use-job";

const test = { kind: "test", target: "openai", destinationId: "shown" } as const;
const result = { kind: "test", target: "openai" } as const;
const connect = vi.fn();
let ports: ReturnType<typeof createFakePort>[] = [];
let requests: { requestId: string }[] = [];

const answer = (fields: object, port = ports.length - 1) =>
  act(() => {
    const event = { v: 1, requestId: requests[port]?.requestId, ...fields } as JobEvent;
    ports[port]?.worker.postMessage(event);
  });

beforeEach(() => {
  ports = [];
  requests = [];
  connect.mockReset().mockImplementation(({ name }: { name: string }) => {
    const port = createFakePort(undefined, name);
    port.worker.onMessage.addListener((request: { requestId: string }) => {
      requests.push(request);
    });
    ports.push(port);
    return port.screen;
  });
  vi.stubGlobal("chrome", { runtime: { connect } });
});
afterEach(() => vi.useRealTimers());

const renderJob = () => renderHook(() => useJob(), { wrapper: StrictMode });
const started = () => {
  const hook = renderJob();
  act(() => hook.result.current.start(test));
  return hook;
};

describe("useJob", () => {
  it("does nothing until it is started", () => {
    const { result: hook } = renderJob();

    expect(hook.current.state).toEqual({ status: "idle" });
    expect(connect).not.toHaveBeenCalled();
  });

  it("opens the job port and sends the request with a new random ID", () => {
    const { result: hook } = started();

    expect(connect).toHaveBeenCalledExactlyOnceWith({ name: "job" });
    const [{ requestId = "" } = {}] = requests;
    expect(requests).toEqual([{ v: 1, requestId, ...test }]);
    expect(requestId).toMatch(/^[\da-f-]{36}$/);
    expect(hook.current.state).toEqual({ status: "running", progress: null });
  });

  it("shows the step, and a heartbeat changes nothing", () => {
    const { result: hook } = started();
    answer({ type: "progress", step: "comparing", done: 2, total: 5 });
    const { state } = hook.current;
    answer({ type: "heartbeat" });

    expect(state).toMatchObject({
      status: "running",
      progress: { step: "comparing", done: 2, total: 5 },
    });
    expect(hook.current.state).toBe(state);
  });

  it("collects what a research job reports on the way, also after Cancel", () => {
    const { result: hook } = started();
    expect(hook.current.findings).toEqual({ summary: null, claims: [] });
    const summary = { summary: "It says so.", opinions: ["I like it."], claimCount: 2 };
    const claims = ["one", "two"].map((claimId) => ({
      ...{ claimId, text: `Claim ${claimId}.`, status: "not-verified", query: "a query" },
    }));
    answer({ type: "summary", ...summary });
    for (const claim of claims) answer({ type: "claim", claim });
    act(() => hook.current.cancel());

    expect(hook.current.state).toEqual({ status: "cancelled" });
    expect(hook.current.findings).toEqual({ summary, claims });
    act(() => hook.current.start(test));
    expect(hook.current.findings).toEqual({ summary: null, claims: [] });
  });

  it("ends with the result and closes the port", () => {
    const { result: hook } = started();
    answer({ type: "result", result });

    expect(hook.current.state).toEqual({ status: "done", result });
    expect(ports[0]?.screen.disconnect).toHaveBeenCalled();
  });

  it("ends with the error of the worker", () => {
    const { result: hook } = started();
    const error = { code: "E1", reason: "invalid_key", provider: "openai" };
    answer({ type: "error", error });

    expect(hook.current.state).toEqual({ status: "error", error });
  });

  it("cancel closes the port at once", () => {
    const { result: hook } = started();
    act(() => hook.current.cancel());

    expect(hook.current.state).toEqual({ status: "cancelled" });
    expect(ports[0]?.screen.disconnect).toHaveBeenCalled();
  });

  it("cancel after the end keeps the result", () => {
    const { result: hook } = started();
    answer({ type: "result", result });
    act(() => hook.current.cancel());

    expect(hook.current.state).toEqual({ status: "done", result });
  });

  it("a port that closes too early is E9, and nothing is tried again", () => {
    vi.useFakeTimers();
    const { result: hook } = started();
    act(() => ports[0]?.worker.disconnect());
    act(() => void vi.advanceTimersByTime(3_600_000));

    const error = { code: "E9", reason: "worker_stopped" };
    expect(hook.current.state).toEqual({ status: "error", error });
    expect(connect).toHaveBeenCalledOnce();
  });

  it("a worker that cannot be reached is E9", () => {
    connect.mockImplementation(() => {
      throw new Error("Extension context invalidated.");
    });
    const { result: hook } = started();

    const error = { code: "E9", reason: "worker_unavailable" };
    expect(hook.current.state).toEqual({ status: "error", error });
  });

  it("starting again leaves the first job and ignores what it still sends", () => {
    const { result: hook } = started();
    const [first] = ports;
    act(() => hook.current.start(test));

    expect(first?.screen.disconnect).toHaveBeenCalled();
    expect(requests[0]?.requestId).not.toBe(requests[1]?.requestId);
    answer({ type: "result", result, requestId: requests[0]?.requestId });
    expect(hook.current.state).toEqual({ status: "running", progress: null });
  });

  it("leaving the screen cancels the job", () => {
    const { unmount } = started();
    unmount();

    expect(ports[0]?.screen.disconnect).toHaveBeenCalled();
  });
});
