import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { developmentPolicy, keepListeners, runDev, stopRequest } from "./dev.mjs";

/** A part that notes when it starts and stops. */
const part = (name: string, notes: string[], finished?: Promise<void>) => () => {
  notes.push(`start ${name}`);
  return Promise.resolve({
    ...(finished && { finished }),
    stop: () => {
      notes.push(`stop ${name}`);
      return Promise.resolve();
    },
  });
};
const never = () => new AbortController().signal;

describe("runDev", () => {
  it("stops every part, the last one first, when it is asked to stop", async () => {
    const notes: string[] = [];
    const asked = new AbortController();
    const run = runDev([part("extension", notes), part("browser", notes)], asked.signal);
    await vi.waitFor(() => {
      expect(notes).toEqual(["start extension", "start browser"]);
    });
    asked.abort();
    await run;
    expect(notes.slice(2)).toEqual(["stop browser", "stop extension"]);
  });

  it("stops the rest when the user closes the browser", async () => {
    const notes: string[] = [];
    const parts = [part("extension", notes), part("browser", notes, Promise.resolve())];
    await runDev(parts, never());
    expect(notes.slice(2)).toEqual(["stop browser", "stop extension"]);
  });

  it("starts nothing more after a request to stop, and stops what runs", async () => {
    const notes: string[] = [];
    const asked = new AbortController();
    const slow = async () => {
      const running = await part("extension", notes)();
      asked.abort();
      return running;
    };
    await runDev([slow, part("browser", notes)], asked.signal);
    expect(notes).toEqual(["start extension", "stop extension"]);
  });

  it("stops what runs when a part does not start, and passes the error on", async () => {
    const notes: string[] = [];
    const broken = () => Promise.reject(new Error("no browser"));
    await expect(runDev([part("extension", notes), broken], never())).rejects.toThrow("no browser");
    expect(notes).toEqual(["start extension", "stop extension"]);
  });

  it("stops the other parts too when one does not stop", async () => {
    const notes: string[] = [];
    const stuck = () =>
      Promise.resolve({
        finished: Promise.resolve(),
        stop: () => Promise.reject(new Error("stuck")),
      });
    await expect(runDev([part("extension", notes), stuck], never())).rejects.toThrow(
      "Not everything was stopped",
    );
    expect(notes).toEqual(["start extension", "stop extension"]);
  });
});

it("reports the first error, not the one of the clean-up", async () => {
  const report = vi.spyOn(console, "error").mockReturnValue();
  const stuck = () => Promise.resolve({ stop: () => Promise.reject(new Error("stuck")) });
  const broken = () => Promise.reject(new Error("no browser"));
  await expect(runDev([stuck, broken], never())).rejects.toThrow("no browser");
  expect(report).toHaveBeenCalledOnce();
});

describe("stopRequest", () => {
  it.each(["SIGINT", "SIGTERM", "SIGHUP"])("%s asks to stop, also the second time", (name) => {
    const program = new EventEmitter();
    const signal = stopRequest(program);
    expect(signal.aborted).toBe(false);
    program.emit(name);
    program.emit(name);
    expect(signal.aborted).toBe(true);
    expect(program.listenerCount(name)).toBe(1);
  });
});

describe("keepListeners", () => {
  it("takes out what others add later, and keeps the listeners from before", () => {
    const program = new EventEmitter();
    const signal = stopRequest(program);
    const removeOthers = keepListeners(program, ["SIGTERM"]);
    const others = vi.fn();
    program.once("SIGTERM", others);
    removeOthers();
    program.emit("SIGTERM");
    expect(others).not.toHaveBeenCalled();
    expect(signal.aborted).toBe(true);
  });
});

describe("developmentPolicy", () => {
  it("adds only the development server, for live reload and the font", () => {
    const policy = "script-src 'self'; font-src 'self'; connect-src 'self' https:";
    expect(developmentPolicy(policy, "http://localhost:3001")).toBe(
      "script-src 'self'; font-src 'self' http://localhost:3001; connect-src 'self' https: ws://localhost:3001",
    );
  });
});
