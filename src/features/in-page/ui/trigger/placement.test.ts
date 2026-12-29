import { describe, expect, it } from "vitest";
import type { Box, Room } from "../../domain/page-adapter";
import { findSlot } from "./placement";

const box = (left: number, top: number, right: number, bottom: number): Box => ({
  left,
  top,
  right,
  bottom,
});
const ROW = box(0, 100, 500, 140);
const room = (taken: readonly Box[], rest: Partial<Room> = {}): Room => ({
  anchor: {} as Element,
  rows: [ROW],
  taken,
  isRightToLeft: false,
  ...rest,
});

describe("findSlot", () => {
  it("takes the free place at the end of the row, in the middle of its height", () => {
    expect(findSlot(room([box(0, 104, 200, 136)]))).toEqual({
      form: "full",
      left: 204,
      right: 496,
      top: 106,
      isAtLeft: false,
    });
  });

  it("starts at the other end where text runs from right to left", () => {
    const slot = findSlot(room([box(300, 104, 500, 136)], { isRightToLeft: true }));
    expect(slot).toMatchObject({ left: 4, right: 296, isAtLeft: true });
  });

  it.each([
    [404, "full"],
    [405, "compact"],
    [464, "compact"],
    [465, null],
  ])("with controls up to %i of 500 px the form is %s (AC-001c)", (end, form) => {
    expect(findSlot(room([box(0, 100, end, 140)]))?.form ?? null).toBe(form);
  });

  it("uses a gap between two controls", () => {
    const taken = [box(0, 100, 100, 140), box(240, 100, 500, 140)];
    expect(findSlot(room(taken))).toMatchObject({ form: "full", left: 104, right: 236 });
  });

  it("prefers room for the word over a place nearer to the end", () => {
    const taken = [box(0, 100, 100, 140), box(300, 100, 450, 140)];
    expect(findSlot(room(taken))).toMatchObject({ form: "full", left: 104, right: 296 });
  });

  it("finds the line of the buttons below a text field", () => {
    const form = box(0, 0, 500, 120);
    const taken = [box(8, 8, 492, 70), box(8, 80, 200, 112)];
    expect(findSlot(room(taken, { rows: [form] }))).toMatchObject({ form: "full", top: 82 });
  });

  it("goes to the next row if the first one is full", () => {
    const rows = [ROW, box(0, 0, 500, 48)];
    expect(findSlot(room([box(0, 100, 500, 140)], { rows }))).toMatchObject({ top: 10 });
  });

  it.each([
    ["a row of 27 px", { rows: [box(0, 0, 500, 27)] }],
    ["no row", { rows: [] }],
    ["a row outside of any layout", { rows: [box(0, 0, 0, 0)] }],
  ])("%s gives no place", (_, rest) => {
    expect(findSlot(room([], rest))).toBeNull();
  });

  it("never overlaps anything, whatever stands there", () => {
    let seed = 7;
    const next = (max: number) => (seed = (seed * 48_271) % 2_147_483_647) % max;
    for (let round = 0; round < 500; round += 1) {
      const taken = Array.from({ length: next(12) }, () => {
        const [left, top] = [next(480), 90 + next(50)];
        return box(left, top, left + 5 + next(120), top + 5 + next(40));
      });
      const slot = findSlot(room(taken));
      if (!slot) continue;
      expect(slot.top).toBeGreaterThanOrEqual(ROW.top);
      expect(slot.top + 28).toBeLessThanOrEqual(ROW.bottom);
      for (const one of taken) {
        const isApart =
          one.right <= slot.left ||
          one.left >= slot.right ||
          one.bottom <= slot.top ||
          one.top >= slot.top + 28;
        expect(isApart).toBe(true);
      }
    }
  });

  it("stays fast with very many things in the way", () => {
    const taken = Array.from({ length: 3_000 }, (_, index) =>
      box(index % 490, 0, (index % 490) + 1, index),
    );
    const start = performance.now();
    findSlot(room(taken, { rows: [box(0, 0, 500, 3_000)] }));
    expect(performance.now() - start).toBeLessThan(200);
  });
});
