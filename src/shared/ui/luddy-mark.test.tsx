import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { createMark } from "@/features/in-page/ui/isolated";
import { LuddyMark } from "./luddy-mark";

const shapesOf = (mark: Element | null) =>
  Array.from(mark?.children ?? [], (shape) => [
    shape.tagName,
    ...["width", "height", "rx", "d"].map((name) => shape.getAttribute(name)),
  ]);

it("is the same mark on Luddy's pages and in LinkedIn's page: a tile, an L and a note", () => {
  const onPages = render(<LuddyMark />).container.querySelector("svg");
  const inPage = createMark();

  expect(shapesOf(onPages)).toEqual([
    ["rect", "16", "16", "3.5", null],
    ["path", null, null, null, "M3 3h3v7h7v3H3zM7 9V6a3 3 0 1 1 3 3z"],
  ]);
  expect(shapesOf(inPage)).toEqual(shapesOf(onPages));
  expect(inPage.getAttribute("viewBox")).toBe(onPages?.getAttribute("viewBox"));
});
