/** IP2 with a made-up worker and a made-up page, for the tests of its states and actions. */
import { act, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { Card } from "@/features/in-page/ui/card/card";
import type { CardPage } from "@/features/in-page/ui/card/card-page";
import type { Reading } from "@/features/in-page/domain/page-adapter";
import type { PostContext } from "@/shared/messaging/contracts";
import { destination, sendMessage, source } from "./draft-tab";

export const pageSource = (change: Partial<PostContext> = {}) =>
  source({ origin: "page", text: "Small teams ship more often.", ...change });

export const page = {
  kind: "post" as CardPage["kind"],
  read: vi.fn<CardPage["read"]>(),
  readSelection: vi.fn<CardPage["readSelection"]>(),
  composerState: vi.fn<CardPage["composerState"]>(),
  insert: vi.fn<CardPage["insert"]>(),
  close: vi.fn(),
  focusTitle: vi.fn(),
  report: vi.fn(),
};

const READY = {
  destination: destination as typeof destination | null,
  textBudget: { maxChars: 12_000, maxBytes: null } as Readonly<{
    maxChars: number;
    maxBytes: number | null;
  }> | null,
  pendingIntentId: null,
};
/** What the worker says to `page.view-state` from now on. */
let viewState: () => Promise<unknown>;
export const answers = (change: Partial<typeof READY> = {}) => {
  viewState = () => Promise.resolve({ v: 1, ok: true, data: { ...READY, ...change } });
};
export const refuses = (error: object) => {
  viewState = () => Promise.resolve({ v: 1, ok: false, error });
};
export const waits = () => {
  viewState = () => new Promise(() => undefined);
};
let listeners: ((message: unknown) => void)[] = [];
/** The worker says that something has changed. */
export const signal = () =>
  act(async () => {
    for (const listener of listeners) listener({ type: "state.changed" });
    await Promise.resolve();
  });

/** Call it after `prepareDraftTab`. */
export function prepareCard() {
  for (const mock of Object.values(page)) if (typeof mock === "function") mock.mockReset();
  page.kind = "post";
  page.composerState.mockReturnValue("empty");
  page.insert.mockResolvedValue({ ok: true });
  page.readSelection.mockReturnValue("");
  reads();
  answers();
  listeners = [];
  Object.assign(chrome.runtime, {
    onMessage: {
      addListener: (one: (message: unknown) => void) => void listeners.push(one),
      removeListener: (one: (message: unknown) => void) => {
        listeners = listeners.filter((other) => other !== one);
      },
    },
  });
  sendMessage.mockImplementation(({ type }: { type: string }) =>
    type === "page.view-state" ? viewState() : Promise.resolve({ v: 1, ok: true, data: {} }),
  );
}

export const reads = (
  change: Partial<PostContext> = {},
  replyTarget: Reading["replyTarget"] = "none",
) => page.read.mockReturnValue({ source: pageSource(change), replyTarget });

export async function showCard() {
  let visit = 1;
  const view = render(<Card page={page} visit={visit} isOpen />);
  await act(async () => Promise.resolve());
  const update = (isOpen: boolean) =>
    act(async () => {
      if (isOpen) visit += 1;
      view.rerender(<Card page={page} visit={visit} isOpen={isOpen} />);
      await Promise.resolve();
    });
  return { fold: () => update(false), openAgain: () => update(true), unmount: view.unmount };
}
export const says = (text: string | RegExp) => screen.queryByText(text) !== null;
