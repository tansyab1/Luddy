// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://www.linkedin.com/feed/" }
/** The structure only. Widths need a real layout: see `tests/e2e/card-frame.spec.ts`. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  installTextTraps,
  takeTextReads,
} from "../../../../../tests/fixtures/linkedin/v1/text-traps";
import { PAGES, type PageName } from "../../../../../tests/fixtures/linkedin/v1/pages";
import { installVisibility } from "../../../../../tests/setup/visibility";
import type { Target } from "../../domain/page-adapter";
import { findCardPlace } from "./card-place";
import { findPosts, findTargets } from "./find-posts";
import { readSelection } from "./selection";

function open(name: PageName, kind: Target["kind"] = "post"): Target {
  const parsed = new DOMParser().parseFromString(PAGES[name].html, "text/html");
  document.body.replaceWith(document.adoptNode(parsed.body));
  history.replaceState(null, "", PAGES[name].path);
  getSelection()?.removeAllRanges();
  const targets = [...findPosts()].flatMap((post) => (post ? findTargets(post) : []));
  const target = targets.find((one) => one.kind === kind);
  if (!target) throw new Error("No target");
  return target;
}
const holding = (words: string) => {
  const found = [...document.querySelectorAll("*")].findLast((one) =>
    one.textContent.includes(words),
  );
  if (!found) throw new Error(words);
  return found;
};
const select = (...elements: Element[]) => {
  const range = document.createRange();
  range.setStartBefore(elements[0] as Element);
  range.setEndAfter(elements.at(-1) as Element);
  getSelection()?.addRange(range);
};

beforeEach(() => {
  installTextTraps();
  installVisibility();
  // Without a layout everything has the width 0.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 600, 40));
});

describe("where the card goes", () => {
  it("below the actions of a post whose box is closed", () => {
    const target = open("single-post");
    expect(findCardPlace(target)?.getAttribute("aria-label")).toBe("Post actions");
  });

  it("below the form of an open box", () => {
    const target = open("comments");
    expect(findCardPlace(target)).toBe(target.composer?.closest("form"));
  });

  it("below the reply form, inside the thread", () => {
    const target = open("comments", "reply");
    expect(findCardPlace(target)?.getAttribute("aria-label")).toBe("Add a reply form");
  });

  it("nowhere without actions, and it reads no text", () => {
    const target = open("single-post");
    takeTextReads();
    findCardPlace(target);
    expect(takeTextReads()).toEqual([]);
    for (const one of target.post.querySelectorAll("[role=group]")) one.remove();
    expect(findCardPlace(target)).toBeNull();
  });
});

describe("the selected text (AC-010b)", () => {
  it("is empty without a selection", () => {
    expect(readSelection(open("comments", "reply"))).toBe("");
  });

  it("is the text that the user has marked in this post", () => {
    const target = open("comments", "reply");
    select(holding("First comment."));
    expect(readSelection(target)).toBe("First comment.");
  });

  it("does not come from another place, not even in part", () => {
    const target = open("comments", "reply");
    select(holding("Made-up feed"), holding("First comment."));
    expect(readSelection(target)).toBe("");
  });

  it("does not come from private messages", () => {
    const target = open("private-inside");
    select(holding("PRIVATE-MESSAGE-WORDS"));
    expect(readSelection(target)).toBe("");
  });

  it("does not come from something that the user is writing", () => {
    const target = open("comments", "reply");
    const { composer } = target;
    composer?.append("Not sent yet");
    select(composer as Element);
    expect(readSelection(target)).toBe("");
  });
});
