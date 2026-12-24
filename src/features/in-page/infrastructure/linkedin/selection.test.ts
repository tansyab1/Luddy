// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://www.linkedin.com/feed/" }
/** What of a selection counts. Each case fails if one of the checks is gone. */
import { beforeEach, expect, it, vi } from "vitest";
import type { Target } from "../../domain/page-adapter";
import { readSelection } from "./selection";

const text = (id: string) => document.getElementById(id)?.firstChild as Text;
const target = (id = "post"): Target => ({
  ...{ kind: "post", composer: null, identity: "urn:li:activity:1" },
  post: document.getElementById(id) as Element,
});
/** From the third letter of one element to the end of another. */
const select = (from: string, to: string) => {
  getSelection()?.setBaseAndExtent(text(from), 2, text(to), text(to).length);
};

beforeEach(() => {
  const html = `<p id="before">Words before.</p>
    <article id="post"><p id="own">Words of the post.</p><p id="more">More words.</p>
      <div role="textbox" contenteditable="true" id="box">My answer</div><p id="last">Last.</p></article>
    <p id="after">Words after.</p>
    <aside><article id="private"><p id="secret">Private words.</p></article></aside>`;
  const { body } = new DOMParser().parseFromString(html, "text/html");
  document.body.replaceWith(document.adoptNode(body));
});

it("reads what is selected inside the post", () => {
  select("own", "more");
  expect(readSelection(target())).toMatch(/^rds of the post\.\s*More words\.$/);
});

it.each([
  ["begins before the post", "before", "own"],
  ["ends behind the post", "last", "after"],
  ["is in another place", "after", "after"],
  ["goes over a box in which somebody writes", "more", "last"],
  ["is in such a box", "box", "box"],
])("nothing counts if the selection %s", (_, from, to) => {
  select(from, to);
  expect(getSelection()?.toString()).not.toBe("");
  expect(readSelection(target())).toBe("");
});

it("nothing counts in a post that is among private messages", () => {
  select("secret", "secret");
  expect(readSelection(target("private"))).toBe("");
});

it("nothing counts without a selection, or in a post that is gone", () => {
  getSelection()?.removeAllRanges();
  expect(readSelection(target())).toBe("");
  const post = target();
  post.post.remove();
  vi.spyOn(document, "getSelection").mockReturnValue(getSelection());
  expect(readSelection(post)).toBe("");
});

it("signs that nobody sees are left out (L1)", () => {
  text("own").data = "ab\u{e0041}\u202eWords.";
  select("own", "own");
  expect(readSelection(target())).toBe("Words.");
});
