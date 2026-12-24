import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import { guardedArea } from "./session-area";
import { allowWrites, stopWrites } from "./write-stop";

afterEach(allowWrites);

describe("the shared session area", () => {
  it("reads, writes and removes as Chrome's own", async () => {
    const { area, contents } = createFakeSessionArea();
    const guarded = guardedArea(area);
    await guarded.set({ one: 1, two: 2 });
    expect(await guarded.get("one")).toEqual({ one: 1 });
    await guarded.remove("one");
    expect(contents()).toEqual({ two: 2 });
  });

  it("while writes are stopped it takes nothing in, and still gives and removes", async () => {
    const { area, contents } = createFakeSessionArea();
    const guarded = guardedArea(area);
    await guarded.set({ one: 1 });
    stopWrites();
    await expect(guarded.set({ two: 2 })).rejects.toThrow("WritesStopped");
    expect(await guarded.get(null)).toEqual({ one: 1 });
    await guarded.remove("one");
    expect(contents()).toEqual({});
  });

  it("erasing waits for a write that has begun, however slow, and also if it fails", async () => {
    const { area, contents } = createFakeSessionArea();
    let finish = () => {};
    const slow = vi.fn(async (items: Record<string, unknown>) => {
      await new Promise<void>((resolve) => (finish = resolve));
      await area.set(items);
    });
    const guarded = guardedArea({ ...area, set: slow });
    const write = guarded.set({ late: 1 });
    stopWrites();
    const erased = guarded.erase();
    await new Promise((resolve) => setTimeout(resolve, 20));
    finish();
    await Promise.all([write, erased]);
    expect(contents()).toEqual({});

    allowWrites();
    slow.mockRejectedValueOnce(new Error("made up"));
    const failed = guarded.set({ late: 1 }).catch(() => "failed");
    await guarded.erase();
    expect(await failed).toBe("failed");
  });
});
