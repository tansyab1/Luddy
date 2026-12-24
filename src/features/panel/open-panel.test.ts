import { describe, expect, it, vi } from "vitest";
import type { PostContext } from "@/shared/messaging/contracts";
import { createSessionStore } from "@/shared/storage/session-store";
import { createFakeSessionArea } from "../../../tests/setup/session-area";
import { openPanelWith } from "./open-panel";

const source: PostContext = {
  origin: "page",
  text: "A post",
  target: { role: "Commenter 2", text: "A comment" },
  comments: [{ role: "Author", text: "Another" }],
  isShortened: true,
  hasMedia: true,
};

describe("a page that opens the panel", () => {
  it.each(["draft", "research"] as const)("hands its text to the %s tab", async (tab) => {
    const onIncoming = vi.fn(() => Promise.resolve());
    const session = createSessionStore(createFakeSessionArea().area, { onIncoming });
    await openPanelWith(session)(3, { tab, source });
    expect(await session.readIncoming(3)).toMatchObject({ tab, source });
    expect(await session.readIncoming(4)).toBeNull();
    expect(onIncoming).toHaveBeenCalledOnce();
  });

  it("cannot say that the user has selected or pasted its text", async () => {
    const session = createSessionStore(createFakeSessionArea().area);
    for (const origin of ["selection", "pasted"] as const) {
      await openPanelWith(session)(3, { tab: "draft", source: { ...source, origin } });
      expect((await session.readIncoming(3))?.source?.origin).toBe("page");
    }
  });
});
