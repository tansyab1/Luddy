import { describe, expect, expectTypeOf, it, vi } from "vitest";
import type { Uuid } from "@/shared/lib/uuid";
import { createWorkerEvents, type WorkerEvent } from "./worker-events";

const events: WorkerEvent[] = [
  { type: "extension.installed" },
  { type: "job.finished", kind: "draft", outcome: "completed", providerType: "openai" },
  { type: "draft.used", setId: crypto.randomUUID(), how: "insert" },
];

describe("worker events", () => {
  it.each(events)("$type reaches a subscriber that was there at start-up", async (event) => {
    const channel = createWorkerEvents(vi.fn());
    const listener = vi.fn();
    channel.subscribe(event.type, listener);

    await channel.publish(event);

    expect(listener).toHaveBeenCalledExactlyOnceWith(event);
  });

  it("a subscriber hears only what it asked for", async () => {
    const channel = createWorkerEvents(vi.fn());
    const listener = vi.fn();
    channel.subscribe("draft.used", listener);

    await channel.publish({ type: "extension.installed" });

    expect(listener).not.toHaveBeenCalled();
  });

  it("waits for subscribers, and one that fails does not stop the others", async () => {
    const onFailure = vi.fn();
    const channel = createWorkerEvents(onFailure);
    let isDone = false;
    channel.subscribe("extension.installed", () => {
      throw new Error("made up");
    });
    channel.subscribe("extension.installed", () => Promise.reject(new Error("made up")));
    channel.subscribe("extension.installed", async () => {
      await Promise.resolve();
      isDone = true;
    });

    await channel.publish({ type: "extension.installed" });

    expect(isDone).toBe(true);
    // Without the error, which could hold text.
    expect(onFailure.mock.calls).toEqual([[], []]);
  });

  it("no event can carry text: type", () => {
    type FieldValues<Event> = Event extends unknown ? Event[keyof Event] : never;

    expectTypeOf<Extract<string, FieldValues<WorkerEvent>>>().toEqualTypeOf<never>();
    expectTypeOf<Extract<WorkerEvent, { type: "draft.used" }>["setId"]>().toEqualTypeOf<Uuid>();
    expectTypeOf<Extract<FieldValues<WorkerEvent>, object>>().toEqualTypeOf<never>();
  });
});
