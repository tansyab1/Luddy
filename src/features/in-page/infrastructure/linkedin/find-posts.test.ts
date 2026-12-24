// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://www.linkedin.com/feed/" }
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PAGES, type PageName } from "../../../../../tests/fixtures/linkedin/v1/pages";
import {
  installTextTraps,
  takeTextReads,
} from "../../../../../tests/fixtures/linkedin/v1/text-traps";
import { installVisibility } from "../../../../../tests/setup/visibility";
import { classifyPage } from "./classify";
import { findPosts, findTargets } from "./find-posts";

const PLAIN_POSTS_IN_FEED = 12;

function show(html: string, path = "/feed/") {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  document.body.replaceWith(document.adoptNode(parsed.body));
  history.replaceState(null, "", path);
  takeTextReads();
}
const open = (name: PageName) => show(PAGES[name].html, PAGES[name].path);
const inMain = (html: string) => show(`<main>${html}</main>`);
const posts = () => [...findPosts()].filter((one) => one !== null);
const urns = () => posts().map((one) => one.getAttribute("data-urn")?.split(":").at(-1));

beforeAll(() => {
  installTextTraps();
  installVisibility();
});
beforeEach(() => {
  takeTextReads();
});

describe("classifyPage", () => {
  it.each([
    ["/feed/", "feed"],
    ["/feed", "feed"],
    ["/feed/?x=/messaging/", "feed"],
    ["/feed/update/urn:li:activity:1/", "post"],
    ["/posts/made-up-1/", "post"],
    ["/messaging/", "messaging"],
    ["/messaging/thread/1/", "messaging"],
    ["/MESSAGING/", "messaging"],
    ["/sales/inbox", "messaging"],
    ["/sales/inbox/2", "messaging"],
    ["/talent/inbox", "messaging"],
    ["/feed/messaging", "messaging"],
    ["/feed/%6Dessaging/", "messaging"],
    ["/feedback/", "unknown"],
    ["/in/marker-testa-1/", "unknown"],
    ["/", "unknown"],
  ])("%s is %s (AC-024b)", (path, kind) => {
    show("<main></main>", path);
    expect(classifyPage()).toBe(kind);
  });

  it("does not know a page without a main part", () => {
    show("<div></div>");
    expect(classifyPage()).toBe("unknown");
  });
});

describe("findPosts on every made-up page", () => {
  const expected: Record<PageName, number> = {
    // Nine special posts, one of them an advertisement.
    feed: 8 + PLAIN_POSTS_IN_FEED,
    "single-post": 1,
    comments: 1,
    "unclear-threads": 2,
    "unclear-boxes": 5,
    "named-box": 1,
    "flat-headers": 4,
    "hidden-words": 1,
    "private-inside": 1,
    "many-comments": 1,
    "open-boxes": 3,
    shortened: 1,
    image: 1,
    "no-text": 1,
    advertisement: 0,
    "changed-markup": 0,
    messaging: 0,
    "message-window": 1,
    dialog: 2,
    rtl: 1,
    dark: 3,
    editors: 6,
    containers: 8,
    "card-widths": 3,
    "card-widths-dark": 3,
    "card-widths-rtl": 3,
    "no-space": 1,
  };

  it.each(Object.entries(expected))("%s has %i posts, and no text is read", (name, count) => {
    open(name as PageName);
    const found = posts();
    for (const post of found) findTargets(post);

    expect(found).toHaveLength(count);
    expect(takeTextReads()).toEqual([]);
  });

  it("finds the same without a single class name (NR-012)", () => {
    open("feed");
    const before = urns();
    for (const one of document.querySelectorAll("[class]")) one.removeAttribute("class");
    expect(urns()).toEqual(before);
  });

  it("does nothing on a messaging page, also without a page load (AC-024b)", () => {
    open("feed");
    history.pushState(null, "", "/sales/inbox/");
    expect(posts()).toEqual([]);
  });

  it("leaves the message window out, whatever is inside (AC-024d)", () => {
    open("message-window");
    expect(urns()).toEqual(["102"]);
  });
});

describe("two signals must agree (AC-001c)", () => {
  const actions = (count: number) => `<div role="group">${"<button></button>".repeat(count)}</div>`;
  const author = `<a href="/in/marker-testa-1/"></a>`;
  const URN = `data-urn="urn:li:activity:1"`;

  it.each([
    ["role and address of a post", `<article ${URN}></article>`, 1],
    ["role as an attribute", `<div role="article" ${URN}></div>`, 1],
    ["role, author and actions", `<article>${author}${actions(3)}</article>`, 1],
    ["address, author and actions", `<div ${URN}>${author}${actions(3)}</div>`, 1],
    ["role only", `<article></article>`, 0],
    ["address only", `<div ${URN}></div>`, 0],
    ["author and actions only", `<div>${author}${actions(3)}</div>`, 0],
    ["role and author", `<article>${author}</article>`, 0],
    ["role and actions", `<article>${actions(3)}</article>`, 0],
    ["role with the two actions of a comment", `<article>${author}${actions(2)}</article>`, 0],
    ["another kind of address", `<article data-urn="urn:li:job:1"></article>`, 0],
  ])("%s", (_, html, count) => {
    inMain(html);
    expect(posts()).toHaveLength(count);
  });

  it("a comment is no post, although its signals agree", () => {
    inMain(`<article data-id="urn:li:comment:(activity:1,2)">${author}${actions(3)}</article>`);
    expect(posts()).toEqual([]);
  });

  it("a post inside another post belongs to it", () => {
    inMain(`<article ${URN}><article data-urn="urn:li:activity:2"></article></article>`);
    expect(urns()).toEqual(["1"]);
  });

  it("nothing outside the main part and modal dialogs counts", () => {
    show(`<article ${URN}></article><main></main>`);
    expect(posts()).toEqual([]);
  });
});

describe("message windows and advertisements: one sign is enough to stay away", () => {
  const post = `<article data-urn="urn:li:activity:1"></article>`;
  it.each([
    ["a log", `<div role="log">${post}</div>`],
    ["a dialog that is not modal", `<div role="dialog">${post}</div>`],
    ["a label", `<div aria-label="New Message">${post}</div>`],
    ["an address", `<div data-urn="urn:li:messagingThread:1">${post}</div>`],
    ["a conversation", `<div data-id="conversation-1">${post}</div>`],
    ["an aside", `<aside>${post}</aside>`],
    ["an advertisement", `<div data-ad-id="1">${post}</div>`],
    ["a promoted label inside", post.replace("><", `><span aria-label="Promoted"></span><`)],
    ["a sponsored address", post.replace("activity:1", "sponsoredCreative:1")],
  ])("%s", (_, html) => {
    inMain(html);
    expect(posts()).toEqual([]);
  });
});

describe("findTargets", () => {
  const targetsOf = (name: PageName) => {
    open(name);
    return posts().map((post) =>
      findTargets(post).map(({ kind, composer }) => [kind, composer?.getAttribute("aria-label")]),
    );
  };

  it("gives the post its open box, and each reply box a target of its own (AC-001a)", () => {
    expect(targetsOf("comments")).toEqual([
      [
        ["post", "Add a comment"],
        ["reply", "Add a reply"],
      ],
    ]);
  });

  it("never takes a box for the post's that could be another one (C1)", () => {
    expect(targetsOf("unclear-boxes")).toEqual(Array(5).fill([["post", undefined]]));
  });

  it("takes the box that the Comment button names, also below the comments", () => {
    expect(targetsOf("named-box")).toEqual([[["post", "Add a comment"]]]);
  });

  it("knows the box without an English label, by the open Comment button above it", () => {
    expect(targetsOf("rtl")).toEqual([[["post", "أضف تعليقًا"]]]);
    document.querySelector("[role=group] [aria-expanded]")?.setAttribute("aria-expanded", "false");
    expect(posts().map((post) => findTargets(post)[0]?.composer)).toEqual([null]);
  });

  it("gives a post without an open box no composer", () => {
    expect(targetsOf("single-post")).toEqual([[["post", undefined]]]);
  });

  /** Here a box would be the post's by its place and its label. */
  const postWith = (html: string) =>
    `<article data-urn="urn:li:activity:1"><a href="/in/marker-testa-1/"></a><div role="group"><button></button><button></button><button></button></div>${html}</article>`;

  it("takes a labelled box right after the actions", () => {
    inMain(postWith(`<form><textarea aria-label="Comment"></textarea></form>`));
    expect(posts().flatMap(findTargets)[0]?.composer?.localName).toBe("textarea");
  });

  it("does not choose between two boxes that could be the post's", () => {
    const box = `<form><div role="textbox" contenteditable="true" aria-label="comment"></div></form>`;
    inMain(postWith(box + box));
    const [post] = posts();
    expect(post && findTargets(post)).toMatchObject([{ kind: "post", composer: null }]);
  });

  it("a post keeps its address as its identity, and so does a comment", () => {
    open("comments");
    expect(posts().flatMap(findTargets)).toMatchObject([
      { kind: "post", identity: "urn:li:activity:108" },
      {
        kind: "reply",
        identity: "urn:li:activity:108 urn:li:comment:(activity:1,2) urn:li:comment:(activity:1,2)",
      },
    ]);
    inMain(
      `<article><a href="/in/marker-testa-1/"></a><div role="group">${"<button></button>".repeat(3)}</div></article>`,
    );
    expect(posts().flatMap(findTargets)).toMatchObject([{ identity: null }]);
  });

  it.each([
    ["hidden", `<div hidden><textarea aria-label="comment"></textarea></div>`],
    ["read-only", `<form><textarea aria-label="comment" readonly></textarea></form>`],
    ["disabled", `<form><textarea aria-label="comment" disabled></textarea></form>`],
    [
      "not editable",
      `<form><div role="textbox" contenteditable="false" aria-label="comment"></div></form>`,
    ],
    [
      "editable, but no text box",
      `<form><div contenteditable="true" aria-label="comment"></div></form>`,
    ],
    ["a text box without form or label", `<div role="textbox" contenteditable="true"></div>`],
    [
      "a message box",
      `<form aria-label="Message"><textarea aria-label="comment"></textarea></form>`,
    ],
    [
      "in a post inside the post",
      `<article data-urn="urn:li:activity:2"><form><textarea aria-label="comment"></textarea></form></article>`,
    ],
  ])("ignores a box that is %s", (_, html) => {
    inMain(postWith(html));
    const [post] = posts();
    expect(post && findTargets(post)).toMatchObject([{ kind: "post", composer: null }]);
  });

  it("gives nothing for a post that is gone or is none any more", () => {
    open("single-post");
    const [post] = posts();
    post?.removeAttribute("data-urn");
    post?.setAttribute("role", "none");
    post?.querySelector("[role=group]")?.remove();
    // `article` alone is one signal.
    expect(post && findTargets(post)).toEqual([]);
    open("single-post");
    const [other] = posts();
    other?.remove();
    expect(other && findTargets(other)).toEqual([]);
  });
});

/** The work is counted. How long jsdom takes for 8,000 elements says nothing about Chrome. */
const SLOW = { timeout: 60_000 };

describe("a hostile page", () => {
  it("cannot hide behind form fields that are named like functions", () => {
    const names = ["querySelectorAll", "closest", "matches", "getAttribute", "contains"];
    const fields = [...names, "parentElement", "parentNode", "isConnected", "children"]
      .map((name) => `<input name="${name}">`)
      .join("");
    inMain(
      `<form role="article" data-urn="urn:li:activity:1">${fields}<textarea aria-label="x"></textarea></form>`,
    );
    const [post] = posts();
    expect(post).toBeDefined();
    expect(post && findTargets(post)).toHaveLength(1);
  });

  it("cannot make a scan endless or slow: deep nesting, many signs, repeated labels", SLOW, () => {
    inMain("");
    const main = document.querySelector("main") as Element;
    let deepest = main;
    for (let depth = 0; depth < 3_000; depth += 1) {
      const next = document.createElement(depth % 2 ? "div" : "article");
      next.setAttribute("aria-label", "Post");
      deepest.append(next);
      deepest = next;
    }
    const wide = document.createDocumentFragment();
    for (let index = 0; index < 5_000; index += 1) wide.append(document.createElement("article"));
    main.append(wide);
    const descents = vi.spyOn(Element.prototype, "querySelector");

    let steps = 0;
    for (const post of findPosts()) {
      steps += 1;
      expect(post).toBeNull();
    }

    expect(steps).toBeLessThanOrEqual(2_000);
    // Each of these can walk through everything below an element.
    expect(descents.mock.calls.length).toBeLessThanOrEqual(1_000);
  });

  it("can remove what a scan has not reached yet", () => {
    open("feed");
    const scan = findPosts();
    scan.next();
    document.body.replaceChildren();
    expect([...scan].filter(Boolean)).toEqual([]);
  });
});

it("the adapter names no class of the page (NR-012)", () => {
  const folder = import.meta.dirname;
  const files = readdirSync(folder).filter((name) => /(?<!\.test)\.ts$/.test(name));
  expect(files.length).toBeGreaterThan(3);
  for (const name of files) {
    const code = readFileSync(join(folder, name), "utf8");
    expect(code, name).not.toMatch(
      /className|classList|\[class|["'`,\s]\.[a-z][\w-]*[-_][\w-]+["'`, ]/,
    );
  }
});
