/** How the end-to-end tests start a browser, with a made-up browser. */
import { describe, expect, it, vi } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { keepFolder, startWithWorker } from "../e2e/support/browser-start";

const EXTENSION = tmpdir();
const LIMITS = { seenMs: 5, answerMs: 20 };
const WORKER = { url: () => "chrome-extension://made-up/background.js" } as Worker;
const LUDDY_ANSWER = { v: 1, ok: true, data: {} };

type Behaviour = Readonly<{
  /** `late`: Playwright names the worker only after a page has asked it. */
  seen: "at once" | "late" | "never";
  answer: () => Promise<unknown>;
}>;
const answers = () => Promise.resolve(LUDDY_ANSWER);

function browser({ seen, answer }: Behaviour) {
  let known = seen === "at once" ? [WORKER] : [];
  const page = {
    goto: vi.fn(() => Promise.resolve(null)),
    evaluate: vi.fn(async () => {
      const said = await answer();
      if (seen === "late") known = [WORKER];
      return said;
    }),
    close: vi.fn(() => Promise.resolve()),
  };
  const context = {
    serviceWorkers: () => known,
    waitForEvent: () => Promise.reject(new Error("Timeout exceeded while waiting for event")),
    newPage: () => Promise.resolve(page as unknown as Page),
    close: vi.fn(() => Promise.resolve()),
  };
  return { context: context as unknown as BrowserContext, close: context.close, page };
}

function start(...behaviours: Behaviour[]) {
  const browsers = behaviours.map(browser);
  const launch = vi.fn(() => {
    const next = browsers[launch.mock.calls.length - 1];
    return next ? Promise.resolve(next.context) : Promise.reject(new Error("too many starts"));
  });
  const beforeNext = vi.fn();
  const note = vi.fn();
  const started = startWithWorker({ launch, extension: EXTENSION, beforeNext, note, ...LIMITS });
  return { started, browsers, launch, beforeNext, note };
}

const BLIND = { seen: "never", answer: answers } as const;
const NORMAL = { seen: "at once", answer: answers } as const;

describe("a browser whose worker Playwright sees", () => {
  it("is used as it is, and nobody asks the worker anything", async () => {
    const { started, browsers, launch, note } = start(NORMAL);
    expect(await started).toEqual({ context: browsers[0]?.context, worker: WORKER });
    expect(launch).toHaveBeenCalledTimes(1);
    expect(browsers[0]?.page.goto).not.toHaveBeenCalled();
    expect(note).not.toHaveBeenCalled();
  });

  it("is used too if that takes a little longer", async () => {
    const { started, browsers, launch, note } = start({ seen: "late", answer: answers });
    expect(await started).toEqual({ context: browsers[0]?.context, worker: WORKER });
    expect(launch).toHaveBeenCalledTimes(1);
    expect(browsers[0]?.page.close).toHaveBeenCalledTimes(1);
    expect(note.mock.calls).toEqual([[expect.stringMatching(/only after .* asked/)]]);
  });
});

describe("a browser whose worker answers, but which Playwright does not see", () => {
  it("is closed and started again, and that is printed", async () => {
    const { started, browsers, beforeNext, note } = start(BLIND, NORMAL);
    expect((await started).context).toBe(browsers[1]?.context);
    expect(browsers[0]?.close).toHaveBeenCalledTimes(1);
    expect(beforeNext).toHaveBeenCalledTimes(1);
    expect(note.mock.calls).toEqual([[expect.stringMatching(/does not see.*start 2 of 3/)]]);
  });

  it("fails the test after three starts", async () => {
    const { started, browsers, launch } = start(BLIND, BLIND, BLIND, NORMAL);
    await expect(started).rejects.toThrow(/did not see the worker in 3 starts/);
    expect(launch).toHaveBeenCalledTimes(3);
    expect(browsers.slice(0, 3).map(({ close }) => close.mock.calls.length)).toEqual([1, 1, 1]);
  });
});

it("a new start finds the profile as it was before the first one", () => {
  const folder = mkdtempSync(join(tmpdir(), "luddy-kept-"));
  try {
    writeFileSync(join(folder, "state"), "old version");
    const kept = keepFolder(folder);
    for (const start of ["first", "second"]) {
      writeFileSync(join(folder, "state"), `updated by the ${start}`);
      writeFileSync(join(folder, "new"), "");
      kept.restore();
      expect(readFileSync(join(folder, "state"), "utf8")).toBe("old version");
      expect(existsSync(join(folder, "new"))).toBe(false);
    }
    kept.forget();
    expect(existsSync(kept.copy)).toBe(false);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

describe("a worker that does not work", () => {
  it.each([
    ["never answers", () => new Promise(() => {}), /does not answer/],
    ["is not there", () => Promise.reject(new Error("Receiving end does not exist")), /Receiving/],
    ["answers something else", () => Promise.resolve(undefined), /does not answer/],
  ])("%s: the test fails, and nothing is started again", async (_, answer, message) => {
    const { started, browsers, launch, note } = start({ seen: "never", answer }, NORMAL);
    await expect(started).rejects.toThrow(message);
    expect(launch).toHaveBeenCalledTimes(1);
    expect(browsers[0]?.close).toHaveBeenCalledTimes(1);
    expect(note).not.toHaveBeenCalled();
  });
});
