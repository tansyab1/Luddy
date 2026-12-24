// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://www.linkedin.com/feed/" }
/** What needs no real editor. jsdom has no `execCommand`: `tests/e2e/insert.spec.ts` does the rest. */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PAGES, type PageName } from "../../../../../tests/fixtures/linkedin/v1/pages";
import { installVisibility } from "../../../../../tests/setup/visibility";
import type { Target } from "../../domain/page-adapter";
import { editorText, findComposer, insert } from "./composer";
import { findPosts, findTargets } from "./find-posts";

function show(html: string, path = "/feed/") {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  document.body.replaceWith(document.adoptNode(parsed.body));
  history.replaceState(null, "", path);
}
const fill = (box: Element | undefined, html: string) =>
  box?.replaceChildren(...new DOMParser().parseFromString(html, "text/html").body.childNodes);
const open = (name: PageName) => show(PAGES[name].html, PAGES[name].path);
const targets = () => [...findPosts()].flatMap((post) => (post ? findTargets(post) : []));
const target = (index = 0, kind: Target["kind"] = "post") => {
  const found = targets().filter((one) => one.kind === kind)[index];
  if (!found) throw new Error("No such target");
  return found;
};
const editors = () => [...document.querySelectorAll("[role=textbox]")];

/** Acts as Chrome does for a plain editor. */
const command = vi.fn((_: string, __: boolean, text: string) => {
  document.activeElement?.append(text);
  return true;
});

beforeAll(installVisibility);
beforeEach(() => {
  command.mockClear();
  Object.defineProperty(Document.prototype, "execCommand", { value: command, configurable: true });
});

describe("findComposer", () => {
  it("knows a closed, an empty and a filled box", () => {
    open("open-boxes");
    expect(findComposer(target(0))).toEqual({ state: "closed" });
    expect(findComposer(target(1))).toEqual({ state: "empty", box: editors()[0] });
    expect(findComposer(target(2))).toEqual({ state: "has-text", box: editors()[1] });
  });

  it("finds a box that the page has opened since then", () => {
    open("open-boxes");
    const closed = target(0);
    const form = document.querySelector("form");
    closed.post.append(form?.cloneNode(true) ?? "");
    expect(findComposer(closed)).toEqual({ state: "empty", box: editors()[0] });
  });

  it("gives the reply its own box, not that of the post", () => {
    open("comments");
    const post = findComposer(target());
    const reply = findComposer(target(0, "reply"));
    expect(post).toEqual({ state: "empty", box: editors()[0] });
    expect(reply).toEqual({ state: "empty", box: editors()[1] });
  });

  it("does not choose between two boxes", () => {
    open("open-boxes");
    const { post } = target(1);
    post.append(post.querySelector("form")?.cloneNode(true) ?? "");
    expect(findComposer(target(1))).toEqual({ state: "unclear" });
  });

  it("does not follow a reply box to another comment", () => {
    open("comments");
    const reply = target(0, "reply");
    const [first] = document.querySelectorAll("article article");
    first?.append(reply.composer?.closest("form") ?? "");
    expect(findComposer(reply)).toEqual({ state: "closed" });
  });

  it("finds nothing on a private page or after the post is gone", () => {
    open("open-boxes");
    const filled = target(2);
    history.pushState(null, "", "/messaging/");
    expect(findComposer(filled)).toEqual({ state: "closed" });
    history.pushState(null, "", "/feed/");
    filled.post.remove();
    expect(findComposer(filled)).toEqual({ state: "closed" });
  });

  it.each([
    ["spaces only", "  \n ", "empty"],
    ["a paragraph that keeps the line open", "<p><br></p>", "empty"],
    ["characters without width", "\u200b\ufeff", "empty"],
    ["a mention that is a picture", `<img src="/x" alt="">`, "has-text"],
    ["one letter", "<p>a</p>", "has-text"],
  ])("a box with %s", (_, html, state) => {
    open("open-boxes");
    fill(editors()[0], html);
    expect(findComposer(target(1)).state).toBe(state);
  });
});

describe("a box that may belong to something else (the page is not clear)", () => {
  it.each([
    ["beside its comment", 0],
    ["in a comment without an address", 1],
    ["in a comment without a role", 2],
    ["below the comments, with no other sign", 3],
    ["in a form for something else", 4],
  ])("%s: nothing is inserted", async (_, index) => {
    open("unclear-boxes");
    const post = target(index);
    // For the last one this would be a sign, and a wrong one (see C1 in the report).
    const button = post.post.querySelector("[role=group] [aria-expanded]");
    if (index < 4) button?.setAttribute("aria-expanded", "true");
    expect(findComposer(post)).toEqual({ state: "unclear" });
    expect(await insert(post, "For the post", "fill")).toEqual({ ok: false, reason: "unclear" });
    expect(command).not.toHaveBeenCalled();
    expect(editors().every((one) => one.textContent === "")).toBe(true);
  });

  it("a second Comment button inside a comment does not make a reply box the post's", () => {
    open("named-box");
    const inside = document.querySelector("article article [role=group] button");
    inside?.setAttribute("aria-controls", "own-box");
    expect(findComposer(target())).toEqual({ state: "unclear" });
  });
});

describe("an element that the page uses again for something else", () => {
  it("a post: the draft does not go under the other post", async () => {
    open("open-boxes");
    const post = target(1);
    post.post.setAttribute("data-urn", "urn:li:activity:999");
    expect(findComposer(post)).toEqual({ state: "closed" });
    expect(await insert(post, "For the first", "fill")).toEqual({ ok: false, reason: "closed" });
    expect(command).not.toHaveBeenCalled();
  });

  it("a comment: neither", () => {
    open("comments");
    const reply = target(0, "reply");
    if (reply.kind === "reply") reply.comment.setAttribute("data-id", "urn:li:comment:(1,999)");
    expect(findComposer(reply)).toEqual({ state: "closed" });
  });

  it("a post without an address could be another one at any moment, so its box is unclear", () => {
    open("open-boxes");
    document.querySelectorAll("main article")[1]?.removeAttribute("data-urn");
    expect(findComposer(target(1))).toEqual({ state: "unclear" });
  });
});

describe("editorText: the words of an editor, line by line", () => {
  it.each([
    ["one\ntwo", "one\ntwo"],
    ["one<br>two", "one\ntwo"],
    ["one<br><br>two", "one\n\ntwo"],
    ["<p>one</p><p>two</p>", "one\ntwo"],
    ["<p>one</p><p><br></p><p>two</p>", "one\n\ntwo"],
    ["one<div>two</div><div><br></div><div>three</div>", "one\ntwo\n\nthree"],
    ["<p>one<br>two</p>", "one\ntwo"],
    ["<div><div>one</div><div>two</div></div>", "one\ntwo"],
    ["one&nbsp; two", "one  two"],
    ["<b>o</b>ne<br>", "one"],
    ["<p>السلام 🚀</p>", "السلام 🚀"],
    ["", ""],
  ])("%s", (html, text) => {
    const box = document.createElement("div");
    fill(box, html);
    expect(editorText(box)).toBe(text);
  });
});

describe("insert, as far as it needs no real editor", () => {
  it("puts the text into the matched box only, and the focus too (AC-007a)", async () => {
    open("open-boxes");
    expect(await insert(target(1), "My draft", "fill")).toEqual({ ok: true });
    expect(editors().map((one) => one.textContent)).toEqual(["My draft", "My own words"]);
    expect(document.activeElement).toBe(editors()[0]);
    expect(command.mock.calls).toEqual([["insertText", false, "My draft"]]);
  });

  it("never touches a box with text without being told how", async () => {
    open("open-boxes");
    expect(await insert(target(2), "My draft", "fill")).toEqual({ ok: false, reason: "has-text" });
    expect(command).not.toHaveBeenCalled();
    expect(editors()[1]?.textContent).toBe("My own words");
  });

  it("never opens a closed box (R-008)", async () => {
    open("open-boxes");
    const before = document.body.innerHTML;
    for (const mode of ["fill", "append", "replace"] as const) {
      expect(await insert(target(0), "x", mode)).toEqual({ ok: false, reason: "closed" });
    }
    expect(document.body.innerHTML).toBe(before);
  });

  it("stops if the page takes the focus away", async () => {
    open("open-boxes");
    const search = document.querySelector("input");
    editors()[0]?.addEventListener("focus", () => search?.focus());
    expect(await insert(target(1), "x", "fill")).toEqual({ ok: false, reason: "refused" });
    expect(command).not.toHaveBeenCalled();
  });

  it("stops if the page writes something into the box when it gets the focus", async () => {
    open("open-boxes");
    const [box] = editors();
    box?.addEventListener("focus", () => box.append("Hello"));
    expect(await insert(target(1), "x", "fill")).toEqual({ ok: false, reason: "has-text" });
    expect(command).not.toHaveBeenCalled();
  });

  it("stops if the page removes the box when it gets the focus", async () => {
    open("open-boxes");
    const [box] = editors();
    box?.addEventListener("focus", () => box.remove());
    expect(await insert(target(1), "x", "fill")).toEqual({ ok: false, reason: "closed" });
    expect(command).not.toHaveBeenCalled();
  });

  it("reports an editor that refuses, one that changes the text and one that disappears", async () => {
    open("open-boxes");
    command.mockImplementationOnce(() => false);
    expect(await insert(target(1), "x", "fill")).toEqual({ ok: false, reason: "refused" });
    command.mockImplementationOnce(() => {
      document.activeElement?.append("y");
      return true;
    });
    expect(await insert(target(1), "x", "fill")).toEqual({ ok: false, reason: "changed" });
    open("open-boxes");
    command.mockImplementationOnce(() => {
      document.activeElement?.closest("form")?.remove();
      return true;
    });
    expect(await insert(target(1), "x", "fill")).toEqual({ ok: false, reason: "changed" });
  });

  it("does not throw if the command does", async () => {
    open("open-boxes");
    command.mockImplementationOnce(() => {
      throw new Error("made up");
    });
    expect(await insert(target(1), "x", "fill")).toEqual({ ok: false, reason: "refused" });
  });
});
