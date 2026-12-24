import { beforeEach, expect, it, vi } from "vitest";
import { activate } from "./activate";

const executeScript = vi.fn();
beforeEach(() => {
  executeScript.mockReset().mockResolvedValue([]);
  vi.stubGlobal("chrome", { scripting: { executeScript } });
});

const target = { tabId: 7, frameIds: [0] };

it("puts the card and the font into the top frame of the tab that asked, and nowhere else", async () => {
  await activate(7);
  expect(executeScript.mock.calls).toEqual([
    [{ target, files: ["card.js"] }],
    [{ target, files: ["font.js"] }],
  ]);
});

it("works without the font", async () => {
  executeScript.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("made up"));
  await expect(activate(7)).resolves.toBeUndefined();
});

it("fails if the card cannot be put there", async () => {
  executeScript.mockRejectedValue(new Error("made up"));
  await expect(activate(7)).rejects.toThrow();
});
