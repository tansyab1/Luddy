/** The opening of a page in the end-to-end tests: when it may be tried a second time. */
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openPage, openWithoutFaults } from "../e2e/support/open-page";

const ADDRESS = "https://www.linkedin.com/feed/?fixture=comments";
/** The words of Playwright, taken from a run in which it happened. */
const failure = (error: string, address = ADDRESS) =>
  new Error(
    `page.goto: ${error} at ${address}\nCall log:\n  - navigating to "${address}", waiting until "load"\n`,
  );
const CHANGED = failure("net::ERR_NETWORK_CHANGED");

const FAULT = "Failed to load resource: net::ERR_NETWORK_CHANGED";
const ERROR_PAGE = "chrome-error://chromewebdata/";

const goto = vi.fn<(address: string) => Promise<null>>();
const note = vi.fn<(words: string) => void>();
type Frame = Readonly<{ url: () => string; parentFrame: () => object | null }>;
const pageEvents = new EventEmitter();
const show = (url: string, parent: object | null = null) => {
  const frame: Frame = { url: () => url, parentFrame: () => parent };
  pageEvents.emit("framenavigated", frame);
};
const page = {
  goto,
  on: (name: "framenavigated", listener: (frame: Frame) => void) => pageEvents.on(name, listener),
  off: (name: "framenavigated", listener: (frame: Frame) => void) => pageEvents.off(name, listener),
};
const open = (address = ADDRESS) => openPage(page, address, note);
/** As in Chrome: the opening fails, and a moment later the browser shows its own page. */
const failThenShow = (error: unknown) => () => {
  setTimeout(() => show(ERROR_PAGE), 20);
  return Promise.reject(error as Error);
};
beforeEach(() => {
  goto.mockReset().mockResolvedValue(null);
  note.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  expect(pageEvents.listenerCount("framenavigated")).toBe(0);
});

it("opens a page once and prints nothing when nothing fails", async () => {
  await open();
  expect(goto.mock.calls).toEqual([[ADDRESS]]);
  expect(note).not.toHaveBeenCalled();
});

it("opens it again after a change of the network, and prints why", async () => {
  goto.mockImplementationOnce(failThenShow(CHANGED));
  await open();
  expect(goto.mock.calls).toEqual([[ADDRESS], [ADDRESS]]);
  expect(note.mock.calls).toEqual([
    [`[page] The browser reported net::ERR_NETWORK_CHANGED for ${ADDRESS}: try 2 of 3`],
  ]);
});

it("gives up after the third try, with the browser's own error", async () => {
  goto.mockImplementation(failThenShow(CHANGED));
  await expect(open()).rejects.toBe(CHANGED);
  expect(goto).toHaveBeenCalledTimes(3);
  expect(note).toHaveBeenCalledTimes(2);
});

const NAMED = `${ADDRESS}&words=net::ERR_NETWORK_CHANGED at `;
it.each([
  ["another error", failure("net::ERR_CONNECTION_REFUSED"), ADDRESS],
  ["an error with a longer name", failure("net::ERR_NETWORK_CHANGED_TWICE"), ADDRESS],
  [
    "another opening that came between",
    new Error(
      `page.goto: Navigation to "${ADDRESS}" is interrupted by another navigation to "${ERROR_PAGE}"`,
    ),
    ADDRESS,
  ],
  ["a time limit", new Error("page.goto: Timeout 30000ms exceeded."), ADDRESS],
  ["an address that holds the words", failure("net::ERR_ABORTED", NAMED), NAMED],
  ["the words in another place", new Error(`made up: ${CHANGED.message}`), ADDRESS],
  ["something that is no error", CHANGED.message, ADDRESS],
])("%s fails at once", async (_name, error, address) => {
  goto.mockRejectedValue(error);
  await expect(open(address)).rejects.toBe(error);
  expect(goto).toHaveBeenCalledTimes(1);
  expect(note).not.toHaveBeenCalled();
});

it("another error after a change of the network is not tried again", async () => {
  const other = failure("net::ERR_CONNECTION_REFUSED");
  goto.mockImplementationOnce(failThenShow(CHANGED)).mockRejectedValueOnce(other);
  await expect(open()).rejects.toBe(other);
  expect(goto).toHaveBeenCalledTimes(2);
});

describe("the browser's own page for the error", () => {
  it("comes before the next try, however long it takes", async () => {
    vi.useFakeTimers();
    goto.mockRejectedValueOnce(CHANGED);
    const opened = open();
    await vi.advanceTimersByTimeAsync(4_000);
    // Neither a frame inside the page nor another address is that page.
    show(ERROR_PAGE, {});
    show(ADDRESS);
    await vi.advanceTimersByTimeAsync(0);
    expect(goto).toHaveBeenCalledTimes(1);

    show(ERROR_PAGE);
    await opened;
    expect(goto).toHaveBeenCalledTimes(2);
  });

  it("may come before the error is known", async () => {
    goto.mockImplementationOnce(() => {
      show(ERROR_PAGE);
      return Promise.reject(CHANGED);
    });
    await open();
    expect(goto).toHaveBeenCalledTimes(2);
  });

  it("that never comes ends the opening with the first error", async () => {
    vi.useFakeTimers();
    goto.mockRejectedValue(CHANGED);
    const failed = expect(open()).rejects.toBe(CHANGED);
    await vi.advanceTimersByTimeAsync(5_000);
    await failed;
    expect(goto).toHaveBeenCalledTimes(1);
    expect(note).not.toHaveBeenCalled();
  });
});

describe("a visit whose faults are counted", () => {
  const visit = (...visits: string[][]) => {
    let next = 0;
    return openWithoutFaults(page, ADDRESS, () => visits[next++] ?? [], note);
  };

  it("is made once without a fault", async () => {
    await visit([]);
    expect(goto).toHaveBeenCalledTimes(1);
    expect(note).not.toHaveBeenCalled();
  });

  it("is made again if every fault is the change of the network, and prints it", async () => {
    await visit([FAULT, FAULT], []);
    expect(goto).toHaveBeenCalledTimes(2);
    expect(note).toHaveBeenCalledTimes(1);
  });

  it("is made three times at most, together with openings that fail", async () => {
    goto.mockImplementationOnce(failThenShow(CHANGED));
    await expect(visit([], [FAULT], [FAULT], [])).rejects.toThrow(FAULT);
    expect(goto).toHaveBeenCalledTimes(3);
  });

  const VIOLATION = "Refused to load the script because it violates the Content Security Policy";
  it.each([
    ["a violation", [VIOLATION]],
    ["a violation among changes of the network", [FAULT, VIOLATION, FAULT]],
    ["another lost file", ["Failed to load resource: net::ERR_CONNECTION_REFUSED"]],
    ["a longer line with the same words", [`${FAULT} made up`]],
  ])("fails at once for %s, and names every fault", async (_name, faults) => {
    await expect(visit(faults, [])).rejects.toThrow(faults.join("\n"));
    expect(goto).toHaveBeenCalledTimes(1);
    expect(note).not.toHaveBeenCalled();
  });

  it("fails for a violation also when the opening itself failed", async () => {
    goto.mockImplementationOnce(failThenShow(CHANGED));
    await expect(visit([VIOLATION], [])).rejects.toThrow(VIOLATION);
    expect(goto).toHaveBeenCalledTimes(1);
  });
});
