/** The drafts as the card in LinkedIn's page will show them: inside a shadow root, without a portal. */
import { act, render, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { DraftChange } from "@/shared/messaging/contracts";
import { type DraftAdjusting, DraftLedger, type ShownDraft } from "./draft-ledger";

const DRAFTS: readonly ShownDraft[] = [
  { draftId: "one", angle: "insight", text: "A thought.", editedText: null },
  { draftId: "two", angle: "question", text: "Why [your own example]?", editedText: null },
];
const change = vi.fn<(draftId: string, change: DraftChange) => void>();
const cancel = vi.fn();
const undo = vi.fn();
const onOuterKey = vi.fn();
let host: HTMLElement;
let root: ShadowRoot;

const idle: DraftAdjusting = {
  ...{ last: null, isBusy: false, isBlocked: false, isCancelled: false },
  ...{ adjusted: new Map(), notice: null, describedBy: "line", change, cancel, undo },
};

/** Runs a request until Cancel is pressed. */
const Card = ({ adjusting }: { adjusting: Partial<DraftAdjusting> }) => {
  const [last, setLast] = useState<DraftAdjusting["last"]>(null);
  const [isBusy, setBusy] = useState(false);
  return (
    <DraftLedger
      surface="page"
      drafts={DRAFTS}
      unsaved={new Set()}
      adjusting={{
        ...{ ...idle, last, isBusy },
        change: (draftId, wanted) => {
          change(draftId, wanted);
          setLast({ draftId, kind: wanted.kind });
          setBusy(true);
        },
        cancel: () => setBusy(false),
        ...adjusting,
      }}
      onEdit={vi.fn()}
      onCopied={vi.fn()}
    />
  );
};
const show = (adjusting: Partial<DraftAdjusting> = {}) => {
  const container = root.appendChild(document.createElement("div"));
  render(<Card adjusting={adjusting} />, { container });
  return within(container);
};
type View = ReturnType<typeof show>;
const button = (view: View, name: string) => view.getByRole("button", { name });
const press = async (view: View, name: string) => {
  act(() => button(view, name).focus());
  await userEvent.click(button(view, name));
};

beforeEach(() => {
  vi.resetAllMocks();
  host = document.body.appendChild(document.createElement("div"));
  host.addEventListener("keydown", onOuterKey);
  root = host.attachShadow({ mode: "open" });
});
afterEach(() => host.remove());

it("keeps everything inside its root", async () => {
  const outside = document.body.childElementCount;
  const view = show();
  await press(view, "Change tone");

  expect(view.getByRole("radio", { name: "Warmer" })).toBe(root.activeElement);
  expect(document.body.childElementCount).toBe(outside);
});

it("gives the focus to Cancel, and back to the button that was used", async () => {
  const view = show();
  await press(view, "Shorter");
  expect(change).toHaveBeenCalledWith("one", { kind: "shorten" });
  expect(root.activeElement).toBe(button(view, "Cancel"));

  await press(view, "Cancel");
  expect(root.activeElement).toBe(button(view, "Shorter"));
});

it("Esc closes the choice of a tone, and the card around it does not learn of it", async () => {
  const view = show();
  await press(view, "Change tone");
  act(() => {
    root.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }),
    );
  });

  expect(view.queryByRole("radio")).toBeNull();
  expect(root.activeElement).toBe(button(view, "Change tone"));
  expect(onOuterKey).not.toHaveBeenCalled();
});

it("sends nothing while it is blocked", async () => {
  const view = show({ isBlocked: true });
  await press(view, "Shorter");
  await press(view, "Change tone");

  expect(view.queryByRole("radio")).toBeNull();
  expect(change).not.toHaveBeenCalled();
});

it("another draft can be read and copied while one is changed", async () => {
  const view = show();
  await press(view, "Shorter");
  await press(view, "Ask a question");

  expect(button(view, "Copy").getAttribute("aria-disabled")).toBeNull();
  expect(button(view, "Shorter").getAttribute("aria-disabled")).toBe("true");
});
