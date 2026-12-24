import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTurns, TURN_MAX_MS } from "./in-turn";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const never = () => new Promise<never>(() => {});

it("runs one piece of work after the other, in the order of the calls", async () => {
  const inTurn = createTurns();
  const seen: string[] = [];
  const work = (name: string) => async () => {
    seen.push(`${name} starts`);
    await Promise.resolve();
    seen.push(`${name} ends`);
    return name;
  };

  expect(await Promise.all([inTurn(work("a")), inTurn(work("b"))])).toEqual(["a", "b"]);
  expect(seen).toEqual(["a starts", "a ends", "b starts", "b ends"]);
});

it("goes on after a failure, which only its own caller gets", async () => {
  const inTurn = createTurns();
  const failed = inTurn(() => Promise.reject(new Error("made up")));
  const next = inTurn(() => Promise.resolve("fine"));

  await expect(failed).rejects.toThrow("made up");
  expect(await next).toBe("fine");
});

it("work that never ends holds up the next one for a short time only", async () => {
  const inTurn = createTurns();
  void inTurn(never);
  const next = vi.fn(() => Promise.resolve());
  const done = inTurn(next);
  await vi.advanceTimersByTimeAsync(TURN_MAX_MS - 1);
  expect(next).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await done;

  expect(next).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
