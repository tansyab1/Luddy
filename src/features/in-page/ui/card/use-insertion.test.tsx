// @vitest-environment jsdom
import { act, render, renderHook, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { InsertResult } from "../../domain/page-adapter";
import type { CardPage } from "./card-page";
import { inPage } from "@/shared/i18n/en/in-page";
import { insertionInto } from "./use-insertion";

const setUp = (state: "empty" | "has-text") => {
  const answers: ((result: InsertResult) => void)[] = [];
  const insert = vi.fn<CardPage["insert"]>(
    () => new Promise((resolve) => void answers.push(resolve)),
  );
  const page = { insert, composerState: () => state } as unknown as CardPage;
  const onInserted = vi.fn();
  const useInsertion = insertionInto(page, onInserted);
  const draft = { text: "A draft", hasGap: false, goToGap: vi.fn() };
  const { result } = renderHook(() => useInsertion(draft));
  return { insert, onInserted, answers, result };
};

it("a second press while the first one still runs does not insert the draft twice", async () => {
  const { insert, onInserted, answers, result } = setUp("empty");
  act(() => {
    result.current.action?.start();
    result.current.action?.start();
  });
  expect(insert).toHaveBeenCalledOnce();
  await act(() => Promise.resolve(answers[0]?.({ ok: true })));
  expect(onInserted).toHaveBeenCalledOnce();
  act(() => result.current.action?.start());
  expect(insert).toHaveBeenCalledTimes(2);
});

it("asks again if the box has changed since the question (L4 of the review)", async () => {
  const { insert, answers, result } = setUp("has-text");
  act(() => result.current.action?.start());
  const { rerender } = render(result.current.below);
  act(() => screen.getByRole("button", { name: inPage.buttons.replace }).click());
  expect(insert).toHaveBeenLastCalledWith("A draft", "replace");
  await act(() => Promise.resolve(answers[0]?.({ ok: false, reason: "has-text" })));
  rerender(result.current.below);
  expect(screen.getByRole("button", { name: inPage.buttons.replace })).toBeDefined();
});
