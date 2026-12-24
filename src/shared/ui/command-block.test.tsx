import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CommandBlock } from "./command-block";

const COMMAND = "MADE_UP=chrome-extension://abc";

it("copies exactly what it shows, and says so", async () => {
  const user = userEvent.setup();
  render(<CommandBlock label="Value for Ollama" command={COMMAND} />);
  await user.click(screen.getByRole("button", { name: "Copy Value for Ollama" }));

  expect(await navigator.clipboard.readText()).toBe(COMMAND);
  expect((await screen.findByRole("status")).textContent).toBe("Copied.");
});

it("selects the text if copying does not work", async () => {
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("made up"));
  render(<CommandBlock label="Value for Ollama" command={COMMAND} />);
  await user.click(screen.getByRole("button", { name: "Copy Value for Ollama" }));

  expect((await screen.findByRole("status")).textContent).toContain("Copying did not work.");
  expect(window.getSelection()?.toString()).toBe(COMMAND);
});
