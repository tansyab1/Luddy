// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://www.linkedin.com/feed/" }
import { beforeAll, describe, expect, it, vi } from "vitest";
import { postContext } from "@/shared/messaging/contracts";
import {
  LONG_COMMENT,
  MARKER_HEADLINE,
  MARKER_NAMES,
  PAGES,
  type PageName,
  HIDDEN_WORDS,
  PEOPLE,
  PRIVATE_WORDS,
} from "../../../../../tests/fixtures/linkedin/v1/pages";
import {
  installTextTraps,
  takeTextReads,
} from "../../../../../tests/fixtures/linkedin/v1/text-traps";
import { installVisibility } from "../../../../../tests/setup/visibility";
import type { Reading, Target } from "../../domain/page-adapter";
import { findPosts, findTargets } from "./find-posts";
import { readPost } from "./read-post";

function show(html: string, path = "/feed/") {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  document.body.replaceWith(document.adoptNode(parsed.body));
  history.replaceState(null, "", path);
}
const targets = () => [...findPosts()].flatMap((post) => (post ? findTargets(post) : []));
const targetOf = (kind: Target["kind"], index = 0) => {
  const found = targets().filter((one) => one.kind === kind)[index];
  if (!found) throw new Error(`No ${kind} at ${index}`);
  return found;
};
function read(name: PageName, kind: Target["kind"] = "post", index = 0): Reading {
  show(PAGES[name].html, PAGES[name].path);
  const reading = readPost(targetOf(kind, index));
  if (!reading) throw new Error("Nothing was read");
  return reading;
}

const link = (who: keyof typeof PEOPLE) =>
  `<a href="${PEOPLE[who].path}"><span dir="ltr">${PEOPLE[who].name}</span></a>`;
const bar = `<div role="group"><button>Like</button><button>Comment</button><button>Share</button></div>`;
const commentBar = `<div role="group"><button>Like</button><button>Reply</button></div>`;
/** A post with any body. */
const readBody = (body: string, rest = "") => {
  show(
    `<main><article data-urn="urn:li:activity:1"><div>${link("author")}</div>${body}${bar}${rest}</article></main>`,
  );
  return readPost(targetOf("post"));
};
const textOf = (body: string) => readBody(`<div dir="auto">${body}</div>`)?.source.text;
const commentBy = (id: number, who: keyof typeof PEOPLE, text: string, rest = "") =>
  `<article data-id="urn:li:comment:${id}"><div>${link(who)}</div><p dir="auto">${text}</p>${commentBar}${rest}</article>`;
const replyBox = (id = "") =>
  `<form id="${id}"><div role="textbox" contenteditable="true"></div></form>`;

beforeAll(() => {
  installVisibility();
  installTextTraps();
});

describe("the post", () => {
  it("gives its own text", () => {
    expect(read("single-post")).toEqual({
      source: {
        origin: "page",
        text: "A made-up post.",
        target: null,
        comments: [],
        isShortened: false,
        hasMedia: false,
      },
      replyTarget: "none",
    });
  });

  it("keeps line breaks, emphasis, Arabic and emoji", () => {
    expect(read("open-boxes", "post", 2).source.text).toBe(
      "Reviews find half of the faults.\nTests find others.",
    );
    expect(read("rtl").source.text).toBe("الفرق الصغيرة تطلق منتجاتها أكثر. 🚀\nما رأيكم؟");
  });

  it("says that the page shortens it, and leaves it so (AC-003a)", () => {
    const { source } = read("shortened");
    expect(source.isShortened).toBe(true);
    const more = document.querySelector("article button[aria-expanded]");
    expect(more?.getAttribute("aria-expanded")).toBe("false");
    expect(source.text).not.toContain("see more");
  });

  it("says that it holds a picture (AC-003c)", () => {
    const { source } = read("image");
    expect(source).toMatchObject({ text: "Look at this picture.", hasMedia: true });
  });

  it("without text gives an empty text and no other words of the page", () => {
    expect(read("no-text").source).toMatchObject({ text: "", hasMedia: true });
  });

  it("is read alone: no other post and no message (AC-002b, AC-024d)", () => {
    const words = JSON.stringify(read("message-window"));
    expect(words).not.toContain(PRIVATE_WORDS);
    expect(words).not.toContain("PRIVATE-DRAFT");
    expect(read("feed").source.text).toBe("A made-up post.");
  });
});

describe("text of a post in other forms", () => {
  it.each([
    ["paragraphs", "<p>One</p><p>Two</p>", "One\nTwo"],
    ["an empty line", "One<br><br>Two", "One\n\nTwo"],
    ["spaces of the source", "  One \n   two\t three ", "One two three"],
    [
      "a name that the author mentions",
      `Thanks ${PEOPLE.second.name}!`,
      `Thanks ${PEOPLE.second.name}!`,
    ],
    [
      "a mention with a link: the words stay, the address goes",
      `Thanks <a href="${PEOPLE.second.path}">${PEOPLE.second.name}</a>!`,
      `Thanks ${PEOPLE.second.name}!`,
    ],
    ["an emoji that is a picture", `Go <img alt="🚀" src="/x"> now`, "Go 🚀 now"],
    ["another picture", `Go <img alt="${PEOPLE.second.name}" src="/x"> now`, "Go now"],
    ["hidden words", `Shown<span hidden> not shown</span>`, "Shown"],
    ["buttons", `Text<button>...more</button><span role="button">Follow</span>`, "Text"],
    ["code and forms", `Text<script>x()</script><style>x{}</style><form>field</form>`, "Text"],
    ["words that look like markup", "a &lt;b&gt; &amp;amp;", "a <b> &amp;"],
  ])("%s", (_, html, text) => {
    expect(textOf(html)).toBe(text);
  });

  it("keeps the line breaks of preformatted text", () => {
    expect(textOf(`<span style="white-space: pre-wrap">One\nTwo</span>`)).toBe("One\nTwo");
  });

  it("without a decision between two blocks there is no text", () => {
    const reading = readBody(`<p dir="ltr">A headline.</p><p dir="ltr">The post.</p>`);
    expect(reading?.source.text).toBe("");
    const together = `<div><span dir="ltr">A headline.</span><div><p dir="ltr">The post.</p></div></div>`;
    expect(readBody(together)?.source.text).toBe("");
  });

  it("the page's own control for more text decides which block it is", () => {
    const more = `<button aria-expanded="false">...see more</button>`;
    const body = `<p dir="ltr">A headline.</p><div><p dir="ltr">The post.</p>${more}</div>`;
    expect(readBody(body)?.source).toMatchObject({ text: "The post.", isShortened: true });
  });

  it.each([
    [
      "paragraphs side by side",
      `<div><p dir="ltr">Words.</p><p dir="ltr">More.</p></div>`,
      "Words.\nMore.",
    ],
    [
      "a link card",
      `<p dir="ltr">Words.</p><div><a href="https://example.invalid/"><span dir="ltr">A title</span></a></div>`,
      "Words.",
    ],
    [
      "a shared post",
      `<p dir="ltr">Words.</p><article data-urn="urn:li:activity:2"><span dir="ltr">Quoted.</span></article>`,
      "Words.",
    ],
    [
      "a shared post around which there is more",
      `<p dir="ltr">Words.</p><div><article data-urn="urn:li:activity:2"><span dir="ltr">Quoted.</span></article></div>`,
      "Words.",
    ],
    [
      "a picture with a title",
      `<p dir="ltr">Words.</p><figure><img src="/x" alt=""><figcaption dir="ltr">A title</figcaption></figure>`,
      "Words.",
    ],
  ])("%s: the text of the post is clear", (_, body, text) => {
    expect(readBody(body)?.source.text).toBe(text);
  });

  it("finds the text also beside the actions in one part", () => {
    show(
      `<main><article data-urn="urn:li:activity:1"><div>${link("author")}</div><div><p dir="ltr">Words.</p>${bar}</div></article></main>`,
    );
    expect(readPost(targetOf("post"))?.source.text).toBe("Words.");
  });

  it.each([
    ["no author", (post: Element) => post.querySelector("a")?.remove()],
    ["no actions", (post: Element) => post.querySelector("[role=group]")?.remove()],
  ])("with %s nothing is certain, so there is no text", (_, change) => {
    readBody(`<p dir="ltr">Words of somebody.</p>`);
    const target = targetOf("post");
    change(target.post);
    expect(readPost(target)?.source.text).toBe("");
  });
});

describe("names and profile links stay in the page (NR-125)", () => {
  it.each(["comments", "many-comments", "no-text", "image", "unclear-threads"] as const)(
    "%s",
    (name) => {
      show(PAGES[name].html, PAGES[name].path);
      for (const target of targets()) {
        const words = JSON.stringify(readPost(target));
        for (const marker of [...MARKER_NAMES, MARKER_HEADLINE, "/in/", "/company/", "urn:"]) {
          expect(words).not.toContain(marker);
        }
      }
    },
  );

  it.each([
    [
      "somebody who shared or liked the post, above the author",
      `<div>${link("second")} likes this</div><div>${link("author")}</div><p dir="ltr">Words.</p>`,
    ],
    [
      "a name in a text block of its own",
      `<div>${link("second")}</div><div dir="ltr"><a href="/in/marker-testa-1/">${PEOPLE.author.name}</a></div><p dir="ltr">Words.</p>`,
    ],
    [
      "a list of people who liked the post",
      `<div>${link("author")}</div><p dir="ltr">Words.</p><div dir="ltr">${link("second")} and 3 more</div>`,
    ],
  ])("%s", (_, html) => {
    show(`<main><article data-urn="urn:li:activity:1">${html}${bar}</article></main>`);
    const reading = readPost(targetOf("post"));
    expect(reading?.source.text).toBe("Words.");
    for (const name of MARKER_NAMES) expect(JSON.stringify(reading)).not.toContain(name);
  });
});

it("details of the author that are no group are never taken for the text (NR-125)", () => {
  show(PAGES["flat-headers"].html);
  const readings = targets().map((target) => JSON.stringify(readPost(target)?.source));
  expect(readings).toHaveLength(4);
  for (const words of readings) {
    expect(words).toContain(`"text":""`);
    for (const marker of [...MARKER_NAMES, MARKER_HEADLINE]) expect(words).not.toContain(marker);
  }
});

it("a name beside a picture in a group is not taken for the text either", () => {
  const picture = `<div><a href="/in/marker-testa-1/"><img src="/x" alt=""></a></div>`;
  const html = `${picture}<div dir="ltr">${PEOPLE.author.name}</div>${bar}`;
  show(`<main><article data-urn="urn:li:activity:1">${html}</article></main>`);
  expect(readPost(targetOf("post"))?.source.text).toBe("");
});

describe("private messages in the middle of a post", () => {
  it("are not the text, also if they come first", () => {
    expect(read("private-inside").source.text).toBe("Words of the post.");
  });

  it("are no words of a text or a comment around them", () => {
    const log = `<span role="log">${PRIVATE_WORDS}</span>`;
    const window = `<div role="dialog">${commentBy(1, "second", PRIVATE_WORDS)}</div>`;
    const reading = readBody(`<p dir="ltr">Words ${log} here.</p>`, window);
    expect(reading?.source).toMatchObject({ text: "Words here.", comments: [] });
    // Not even the name beside a private message is looked at.
    const readsWith = (rest: string) => {
      takeTextReads();
      readBody(`<p dir="ltr">Words.</p>`, rest);
      return takeTextReads().length;
    };
    expect(readsWith(window)).toBe(readsWith(""));
  });
});

describe("words that nobody sees", () => {
  it.each([
    "font-size: 0",
    "color: transparent",
    "color: rgba(0, 0, 0, 0)",
    "clip-path: inset(100%)",
    "clip-path: circle(0)",
    "position: absolute; clip: rect(0px, 0px, 0px, 0px)",
    "opacity: 0.01",
  ])("%s", (style) => {
    expect(textOf(`Seen <span style="${style}">${HIDDEN_WORDS}</span> words`)).toBe("Seen words");
  });

  it("a part can be shown again inside a part with font size 0", () => {
    const inner = `<span style="font-size: 14px">Seen</span>`;
    expect(textOf(`<span style="font-size: 0">not ${inner}</span>`)).toBe("Seen");
  });
});

describe("the loaded comments", () => {
  it("come with roles, and the same person keeps the same role", () => {
    const { source } = read("comments");
    expect(source.comments).toEqual([
      { role: "Commenter 1", text: "First comment." },
      { role: "Commenter 2", text: "Second comment." },
      { role: "Author", text: "Third comment." },
    ]);
    const twice = readBody(
      `<p dir="ltr">Words.</p>`,
      commentBy(1, "second", "One.") + commentBy(2, "third", "Two.") + commentBy(3, "second", "3."),
    );
    expect(twice?.source.comments.map(({ role }) => role)).toEqual([
      "Commenter 1",
      "Commenter 2",
      "Commenter 1",
    ]);
  });

  it("are at most 20 with 1,500 characters each", () => {
    const { source } = read("many-comments");
    expect(source.comments).toHaveLength(20);
    expect(source.comments[2]?.text).toBe(LONG_COMMENT.slice(0, 1_500).trim());
    expect(postContext.safeParse(source).success).toBe(true);
  });

  it("leave out what the page hides, and comments without words", () => {
    const reading = readBody(
      `<p dir="ltr">Words.</p>`,
      `<div hidden>${commentBy(1, "second", "Hidden.")}</div>${commentBy(2, "third", "")}${commentBy(3, "third", "Shown.")}`,
    );
    expect(reading?.source.comments.map(({ text }) => text)).toEqual(["Shown."]);
  });

  it("for a reply come nearest first, without the answered one", () => {
    const { source, replyTarget } = read("many-comments", "reply");
    expect(replyTarget).toBe("known");
    expect(source.target?.text).toBe("Comment 25.");
    expect(source.comments.slice(0, 4).map(({ text }) => text)).toEqual([
      "Comment 24.",
      "Comment 26.",
      "Comment 23.",
      "Comment 27.",
    ]);
    expect(source.comments).toHaveLength(20);
  });
});

it("leaves out signs that nobody sees, which would be sent all the same (L1)", () => {
  expect(textOf("Hello\u{e0049}\u{e0067} wor\u202eld\u2069!")).toBe("Hello world!");
});

describe("the comment that a reply answers", () => {
  it("is found in a thread of three levels, with the post and the thread (AC-010a)", () => {
    const reading = read("comments", "reply");
    expect(reading.replyTarget).toBe("known");
    expect(reading.source).toMatchObject({
      text: "A post with a thread.",
      target: { role: "Commenter 2", text: "Second comment." },
    });
    expect(reading.source.comments.map(({ text }) => text).sort()).toEqual([
      "First comment.",
      "Third comment.",
    ]);
    expect(postContext.safeParse(reading.source).success).toBe(true);
  });

  it.each([
    ["two open Reply buttons", 0],
    ["a thread with answers and no mark", 1],
  ])("is uncertain with %s (AC-010b)", (_, index) => {
    const reading = read("unclear-threads", "reply", index);
    expect(reading.replyTarget).toBe("uncertain");
    expect(reading.source.target).toBeNull();
  });

  const thread = (inner: string) => {
    readBody(`<p dir="ltr">Words.</p>`, inner);
    return readPost(targetOf("reply"));
  };
  const openReply = (html: string, box: string) =>
    html.replace("<button>Reply", `<button aria-expanded="true" aria-controls="${box}">Reply`);

  it("is the comment around the box if that has no answers", () => {
    const reading = thread(commentBy(1, "second", "Only me.", replyBox()));
    expect(reading?.source.target).toEqual({ role: "Commenter 1", text: "Only me." });
  });

  it("is an answer further down if only its Reply button is open", () => {
    const answer = openReply(commentBy(2, "third", "The answer."), "");
    const reading = thread(commentBy(1, "second", "The first.", answer + replyBox()));
    expect(reading?.source.target?.text).toBe("The answer.");
  });

  it("is uncertain if the button names a box that belongs to another comment", () => {
    const wrong = openReply(commentBy(1, "second", "Elsewhere."), "box");
    const reading = thread(wrong + commentBy(2, "third", "Around the box.", replyBox("box")));
    expect(reading?.replyTarget).toBe("uncertain");
  });

  it("is uncertain if two buttons name the same box", () => {
    const answer = openReply(commentBy(2, "third", "Two."), "box");
    const outer = openReply(commentBy(1, "second", "One.", answer + replyBox("box")), "box");
    expect(thread(outer)?.replyTarget).toBe("uncertain");
  });

  it("is uncertain if the comment has no words to show", () => {
    expect(thread(commentBy(1, "second", "", replyBox()))?.replyTarget).toBe("uncertain");
  });
});

describe("reading changes nothing", () => {
  it("no click, scroll, key, request or change of the page (AC-003a)", () => {
    show(PAGES.comments.html, PAGES.comments.path);
    const before = document.documentElement.innerHTML;
    const events: string[] = [];
    const types = ["click", "keydown", "submit", "focusin", "scroll", "input", "pointerdown"];
    const note = (event: Event) => events.push(event.type);
    for (const type of types) addEventListener(type, note, true);
    const scrolls = ["scrollIntoView", "scrollTo", "scrollBy", "scroll"].map((name) => {
      const spy = vi.fn();
      Object.defineProperty(Element.prototype, name, { value: spy, configurable: true });
      return spy;
    });
    const request = vi.spyOn(globalThis, "fetch");

    for (const target of targets()) readPost(target);

    expect(events).toEqual([]);
    for (const spy of [...scrolls, request]) expect(spy).not.toHaveBeenCalled();
    expect(document.documentElement.innerHTML).toBe(before);
    for (const type of types) removeEventListener(type, note, true);
  });
});

describe("a page that changes or fights back", () => {
  it("a target that is gone, or on a private page now, is not read", () => {
    read("single-post");
    const target = targetOf("post");
    takeTextReads();
    history.pushState(null, "", "/messaging/");
    expect(readPost(target)).toBeNull();
    history.pushState(null, "", "/feed/");
    target.post.remove();
    expect(readPost(target)).toBeNull();
    expect(takeTextReads()).toEqual([]);
  });

  it("a reply box that has left its comment is not read", () => {
    read("comments", "reply");
    const target = targetOf("reply");
    target.composer?.remove();
    expect(readPost(target)).toBeNull();
  });

  it("an endless text is cut and marked as shortened", () => {
    const reading = readBody(`<p dir="ltr">${"word ".repeat(20_000)}</p>`);
    expect(reading?.source.text.length).toBeLessThanOrEqual(50_000);
    expect(reading?.source.isShortened).toBe(true);
    expect(postContext.safeParse(reading?.source).success).toBe(true);
  });

  it("very many and very deep elements are cut, without an error", () => {
    readBody(`<p dir="ltr"></p>`);
    const target = targetOf("post");
    let deepest = target.post.querySelector("p") as Element;
    for (let depth = 0; depth < 1_000; depth += 1) {
      const next = document.createElement("span");
      deepest.append(depth === 0 ? "Start. " : "", next);
      deepest = next;
    }
    deepest.append("THE-END");
    const wide = document.createElement("div");
    for (let index = 0; index < 20_000; index += 1) wide.append(document.createElement("b"));
    wide.append("THE-OTHER-END");
    target.post.querySelector("p")?.append(wide);
    const reading = readPost(target);
    expect(reading?.source.text).toBe("Start.");
    expect(reading?.source.isShortened).toBe(true);
  });

  it("form fields named like functions change nothing", () => {
    const fields = ["firstChild", "nextSibling", "parentElement", "children", "getAttribute"]
      .map((name) => `<input name="${name}">`)
      .join("");
    show(
      `<main><form role="article" data-urn="urn:li:activity:1">${fields}<div>${link("author")}</div><p dir="ltr">Words.</p>${bar}</form></main>`,
    );
    expect(readPost(targetOf("post"))?.source.text).toBe("Words.");
  });
});
