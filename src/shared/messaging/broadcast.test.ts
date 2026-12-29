import { beforeEach, describe, expect, it, vi } from "vitest";
import { createBroadcast } from "./broadcast";

const SIGNAL = { v: 1, type: "state.changed" };
const nobody = () => Promise.reject(new Error("Receiving end does not exist."));
const query = vi.fn<(filter: object) => Promise<{ id?: number }[]>>();
const toTab = vi.fn<(tabId: number, message: object) => Promise<unknown>>();
const toExtension = vi.fn<(message: object) => Promise<unknown>>();
const api = {
  runtime: { sendMessage: toExtension },
  tabs: { query, sendMessage: toTab },
} as unknown as Parameters<typeof createBroadcast>[0]["api"];

beforeEach(() => {
  query.mockReset().mockResolvedValue([{ id: 1 }, {}, { id: 2 }]);
  toTab.mockReset().mockResolvedValue(undefined);
  toExtension.mockReset().mockResolvedValue(undefined);
});

describe("the change signal", () => {
  it("goes to Luddy's pages and to LinkedIn tabs, with a version and a type only", async () => {
    await createBroadcast({ api, hasInPage: true })();

    expect(query).toHaveBeenCalledExactlyOnceWith({ url: "https://www.linkedin.com/*" });
    expect(toExtension.mock.calls).toEqual([[SIGNAL]]);
    expect(toTab.mock.calls).toEqual([
      [1, SIGNAL],
      [2, SIGNAL],
    ]);
  });

  it("goes to every tab after a change of access, as Chrome then hides which show LinkedIn", async () => {
    await createBroadcast({ api, hasInPage: true, isToEveryTab: true })();

    expect(query).toHaveBeenCalledExactlyOnceWith({});
    expect(toTab).toHaveBeenCalledTimes(2);
  });

  it("leaves tabs alone in a build without the in-page part", async () => {
    await createBroadcast({ api, hasInPage: false })();

    expect(toExtension).toHaveBeenCalledOnce();
    expect(query).not.toHaveBeenCalled();
  });

  it("does not fail if nobody listens, or if Chrome does not list the tabs", async () => {
    toExtension.mockImplementation(nobody);
    toTab.mockImplementation(nobody);
    await expect(createBroadcast({ api, hasInPage: true })()).resolves.toBeUndefined();

    query.mockImplementation(nobody);
    await expect(createBroadcast({ api, hasInPage: true })()).resolves.toBeUndefined();
  });

  it("does not wait for a page that never answers", async () => {
    toExtension.mockReturnValue(new Promise(() => undefined));
    toTab.mockReturnValue(new Promise(() => undefined));

    await expect(createBroadcast({ api, hasInPage: true })()).resolves.toBeUndefined();
  });
});
