/** The setup of the end-to-end tests, with a made-up page: when it may ask a second time. */
import { beforeEach, expect, it, vi } from "vitest";
import { type App, setUp } from "../e2e/support/set-up";

const NETWORK_CHANGED = "net::ERR_NETWORK_CHANGED";
const LOST = { type: "error", error: { code: "E6", reason: "connection_failed" } };
const WORKED = { type: "result" };
const SETUP = { mode: "side-panel", provider: "openai" } as const;

type Attempt = Readonly<{ last: object; failures?: readonly string[] }>;

/** The page answers every message, and the connection tests one after the other. */
function made(...attempts: Attempt[]) {
  let failures: readonly string[] = [];
  let tests = 0;
  const evaluate = (_: unknown, message: { kind?: string }) => {
    if (message.kind !== "test") {
      const data = { destination: { destinationId: "made-up" } };
      return Promise.resolve({ ok: true, data });
    }
    const next = attempts[tests++];
    failures = [...failures, ...(next?.failures ?? [])];
    return Promise.resolve(next?.last);
  };
  return {
    app: { evaluate } as unknown as App,
    takeFailures: () => {
      const taken = failures;
      failures = [];
      return Promise.resolve(taken);
    },
    tests: () => tests,
  };
}

const note = vi.fn();
beforeEach(() => note.mockReset());

it("asks again after a change of the network that the browser reported, and prints it", async () => {
  const { app, takeFailures, tests } = made(
    { last: LOST, failures: [NETWORK_CHANGED] },
    { last: WORKED },
  );
  await setUp(app, SETUP, { takeFailures, note });
  expect(tests()).toBe(2);
  expect(note.mock.calls).toEqual([[expect.stringMatching(/ERR_NETWORK_CHANGED.*2 of 3/)]]);
});

it("gives up after three tries", async () => {
  const changed = { last: LOST, failures: [NETWORK_CHANGED] };
  const { app, takeFailures, tests } = made(changed, changed, changed, { last: WORKED });
  await expect(setUp(app, SETUP, { takeFailures, note })).rejects.toThrow(/connection_failed/);
  expect(tests()).toBe(3);
});

it.each<[string, Attempt]>([
  ["another error of the browser", { last: LOST, failures: ["net::ERR_CONNECTION_REFUSED"] }],
  ["no report of the browser", { last: LOST }],
  [
    "a second error beside the change",
    { last: LOST, failures: [NETWORK_CHANGED, "net::ERR_FAILED"] },
  ],
  [
    "another answer of Luddy",
    { last: { type: "error", error: { code: "E9" } }, failures: [NETWORK_CHANGED] },
  ],
])("does not ask again after %s", async (_, first) => {
  const { app, takeFailures, tests } = made(first, { last: WORKED });
  await expect(setUp(app, SETUP, { takeFailures, note })).rejects.toThrow(/The test failed/);
  expect(tests()).toBe(1);
  expect(note).not.toHaveBeenCalled();
});

it("does not take a failure from before the test for one of the test", async () => {
  const { app, takeFailures, tests } = made({ last: LOST }, { last: WORKED });
  const takes = vi.fn(takeFailures).mockResolvedValueOnce([NETWORK_CHANGED]);
  await expect(setUp(app, SETUP, { takeFailures: takes, note })).rejects.toThrow();
  expect(tests()).toBe(1);
});

it("without a browser that reports, asks once", async () => {
  const { app, tests } = made({ last: LOST }, { last: WORKED });
  await expect(setUp(app, SETUP)).rejects.toThrow(/connection_failed/);
  expect(tests()).toBe(1);
});
