// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ask } from "@/shared/messaging/client";
import { useViewState } from "./use-view-state";

vi.mock("@/shared/messaging/client", () => ({ ask: vi.fn(), onStateChanged: () => () => {} }));

it("a slow answer never replaces a newer one: it could name the old destination", async () => {
  const answers: ((name: string) => void)[] = [];
  vi.mocked(ask).mockImplementation(
    () =>
      new Promise((resolve) => {
        answers.push((name) => resolve({ v: 1, ok: true, data: { name } } as never));
      }),
  );
  const { result } = renderHook(() => useViewState(1, true));
  act(() => result.current.askAgain());
  await act(() => Promise.resolve(answers[1]?.("new")));
  expect(result.current).toMatchObject({ data: { name: "new" }, isAsking: false });
  await act(() => Promise.resolve(answers[0]?.("old")));
  expect(result.current).toMatchObject({ data: { name: "new" }, isAsking: false });
});
