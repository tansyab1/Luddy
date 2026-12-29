import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { runWhenIdle } from "./idle";

type Run = (deadline: { didTimeout: boolean; timeRemaining: () => number }) => void;

let waiting: Run[] = [];
let now = 0;
/** The browser calls as it does when it is never idle: only because the wait has run out. */
const callLate = () => waiting.shift()?.({ didTimeout: true, timeRemaining: () => 0 });

beforeEach(() => {
  waiting = [];
  now = 0;
  vi.stubGlobal("requestIdleCallback", (run: Run) => waiting.push(run));
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function* steps(count: number, ms: number) {
  for (let step = 0; step < count; step += 1) {
    now += ms;
    yield;
  }
}

it("does many short steps in one call if the browser is never idle", () => {
  const onEnd = vi.fn();
  runWhenIdle(steps(10, 0.1), onEnd);
  callLate();
  expect(onEnd).toHaveBeenCalledOnce();
});

it("gives the page its turn after a few milliseconds of work", () => {
  const onEnd = vi.fn();
  runWhenIdle(steps(10, 3), onEnd);
  callLate();
  expect(now).toBeLessThanOrEqual(9);
  expect(onEnd).not.toHaveBeenCalled();
  while (waiting.length > 0) callLate();
  expect(onEnd).toHaveBeenCalledOnce();
});

it("stops when the idle time is over", () => {
  let left = 5;
  const work = { next: vi.fn(() => ({ done: false, value: (left -= 1) })) };
  runWhenIdle(work, vi.fn());
  waiting.shift()?.({ didTimeout: false, timeRemaining: () => left });
  expect(work.next).toHaveBeenCalledTimes(3);
});
