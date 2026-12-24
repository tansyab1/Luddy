import { beforeEach, expect, it, vi } from "vitest";
import { registerFont } from "./font";

const made: unknown[][] = [];
const fonts = new Set<{ family: string }>();
beforeEach(() => {
  made.length = 0;
  fonts.clear();
  vi.stubGlobal(
    "FontFace",
    class {
      readonly family: string;
      constructor(...values: [string, Uint8Array, object]) {
        made.push(values);
        this.family = values[0];
      }
    },
  );
  vi.stubGlobal("document", { fonts });
});

it("registers the bytes themselves, under a name of Luddy's own", () => {
  registerFont([{ data: "data:font/woff2;base64,AQID", range: "U+0000-00FF" }]);
  expect(made).toEqual([
    [
      "Luddy Inter",
      new Uint8Array([1, 2, 3]).buffer,
      { weight: "100 900", unicodeRange: "U+0000-00FF" },
    ],
  ]);
  expect(fonts.size).toBe(1);
});

it("registers it once in a page", () => {
  const parts = [{ data: "data:font/woff2;base64,AQID", range: "U+0000-00FF" }];
  registerFont(parts);
  registerFont(parts);
  expect(fonts.size).toBe(1);
});
