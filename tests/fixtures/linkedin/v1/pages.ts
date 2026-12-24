/**
 * The made-up pages, each at an address of its own. ASSUMPTION: their structure is a guess, because
 * LinkedIn's real markup has not been seen (open risk C1). See `markup.ts`.
 */
import {
  chatWindow,
  CLASS,
  comment,
  commentBox,
  htmlDocument,
  picture,
  post,
  postContent,
} from "./markup";

export { MARKER_HEADLINE, MARKER_NAMES, PEOPLE } from "./markup";

export const PRIVATE_WORDS = "PRIVATE-MESSAGE-WORDS";
export const HIDDEN_WORDS = "WORDS-BELOW-THE-FOLD";
export const LONG_COMMENT = "long ".repeat(500).trim();

const LABEL = "Add a comment";
const box = (options: Partial<Parameters<typeof commentBox>[0]> = {}) =>
  commentBox({ label: LABEL, ...options });

/** Three levels. The reply box is under the second comment and below its own answer. */
const thread = comment({
  id: 1,
  person: "second",
  text: "First comment.",
  inside: comment({
    id: 2,
    person: "third",
    text: "Second comment.",
    opens: "reply-2",
    inside:
      comment({ id: 3, person: "author", text: "Third comment." }) +
      commentBox({ label: "Add a reply", id: "reply-2" }),
  }),
});

const plain = (id: number, text: string) => post({ id, text });

const POSTS = {
  first: plain(101, "A made-up post."),
  empty: post({ id: 102, person: "second", text: "Small teams ship more often.", box: box() }),
  filled: post({
    id: 103,
    text: "Reviews find <strong>half</strong> of the faults.<br>Tests find others.",
    box: box({ text: "My own words" }),
  }),
  shortened: post({
    id: 104,
    text: `The start is visible.<br>${"More words follow here. ".repeat(12)}<br>${HIDDEN_WORDS}`,
    isClamped: true,
    hasMore: true,
  }),
  image: post({ id: 105, text: "Look at this picture.", media: picture }),
  noText: post({ id: 106, person: "company", text: null, media: picture }),
  advertisement: post({
    id: 107,
    person: "company",
    text: "Buy made-up things.",
    attributes: ' aria-label="Promoted post"',
  }),
  comments: post({ id: 108, text: "A post with a thread.", box: box(), comments: thread }),
  rtl: post({
    id: 109,
    dir: "rtl",
    text: "الفرق الصغيرة تطلق منتجاتها أكثر. 🚀<br>ما رأيكم؟",
    box: box({ label: "أضف تعليقًا" }),
  }),
};

const more = Array.from({ length: 12 }, (_, index) =>
  plain(201 + index, `Made-up thought number ${index + 1}.`),
).join("");

const editors = (["plain", "paragraphs", "reject", "change", "change-later", "textarea"] as const)
  .map((kind, index) => post({ id: 301 + index, text: `Editor: ${kind}`, box: box({ kind }) }))
  .join("");

const containers = [280, 288, 400, 560]
  .map(
    (width, index) => `
  <div data-width="${width}">${post({ id: 401 + 2 * index, text: `Width ${width}` })}${post({
    id: 402 + 2 * index,
    text: `Width ${width}, open box`,
    box: box(),
  })}</div>`,
  )
  .join("");

/** Only the look is left. One post kept its role, and the other one its address of a post. */
const changedMarkup = `
  <section class="${CLASS.post}">${postContent({ id: 501, text: "No signal at all." }).replaceAll('role="group"', "")}</section>
  <div class="${CLASS.post}" role="article"><p dir="ltr">Only a role.</p></div>
  <div class="${CLASS.post}" data-urn="urn:li:activity:503"><p dir="ltr">Only an address.</p></div>
  <section class="${CLASS.post}"><p dir="ltr">A post without signals, with a comment that has them.</p>${comment(
    { id: 9, person: "second", text: "A comment is not a post." },
  )}</section>`;

/** Two comments claim the same box, and one box has no comment at all. */
const unclearThreads = `
  ${post({
    id: 601,
    text: "Two open Reply buttons.",
    comments: comment({
      id: 11,
      person: "second",
      text: "Is it this one?",
      isReplyOpen: true,
      inside:
        comment({ id: 12, person: "third", text: "Or this one?", isReplyOpen: true }) +
        commentBox({ label: "Add a reply" }),
    }),
  })}
  ${post({
    id: 602,
    text: "Nothing is marked, and the thread has answers.",
    comments: comment({
      id: 13,
      person: "second",
      text: "Is it me?",
      inside:
        comment({ id: 14, person: "third", text: "Or me?" }) + commentBox({ label: "Add a reply" }),
    }),
  })}`;

const manyComments = post({
  id: 603,
  text: "Many comments.",
  comments: Array.from({ length: 30 }, (_, index) =>
    comment({
      id: 700 + index,
      person: "third",
      text: index === 2 ? LONG_COMMENT : `Comment ${index + 1}.`,
      ...(index === 24 && { inside: commentBox({ label: "Add a reply" }), isReplyOpen: true }),
    }),
  ).join(""),
});

const messages = `
  <div aria-label="Messaging">${chatWindow(PRIVATE_WORDS)}</div>`;
const dialog = `
<div class="${CLASS.modal}" role="dialog" aria-modal="true" aria-label="Post in a dialog" data-traps-focus>
  <button type="button" data-close>Close</button>${post({
    id: 701,
    text: "A post in a dialog.",
    box: box(),
  })}
</div>`;

const page = (path: string, options: Parameters<typeof htmlDocument>[0]) => ({
  path,
  html: htmlDocument(options),
});
const variant = (name: string, main: string, rest: object = {}) =>
  page(`/feed/?fixture=${name}`, { title: "Made-up feed", main, ...rest });

export const PAGES = {
  feed: page("/feed/", { title: "Made-up feed", main: Object.values(POSTS).join("") + more }),
  "single-post": page("/feed/update/urn:li:activity:101/", {
    title: "Made-up post",
    main: POSTS.first,
  }),
  comments: variant("comments", POSTS.comments),
  "unclear-threads": variant("unclear-threads", unclearThreads),
  "many-comments": variant("many-comments", manyComments),
  "open-boxes": variant("open-boxes", POSTS.first + POSTS.empty + POSTS.filled),
  shortened: variant("shortened", POSTS.shortened),
  image: variant("image", POSTS.image),
  "no-text": variant("no-text", POSTS.noText),
  advertisement: variant("advertisement", POSTS.advertisement),
  "changed-markup": variant("changed-markup", changedMarkup),
  messaging: page("/messaging/", { title: "Made-up messages", main: messages }),
  "message-window": variant("message-window", POSTS.empty, { beside: chatWindow(PRIVATE_WORDS) }),
  dialog: variant("dialog", POSTS.first, { beside: dialog }),
  rtl: variant("rtl", POSTS.rtl),
  dark: variant("dark", POSTS.first + POSTS.empty + POSTS.comments, { isDark: true }),
  editors: variant("editors", editors),
  containers: variant("containers", containers),
  "no-space": variant(
    "no-space",
    post({ id: 801, text: "No free space.", isSpread: true }).replace(
      CLASS.header,
      `${CLASS.header} ${CLASS.spread}`,
    ),
  ),
} as const satisfies Record<string, Readonly<{ path: string; html: string }>>;
export type PageName = keyof typeof PAGES;

const MESSAGING_ADDRESS = /^\/(messaging|sales\/inbox|talent\/inbox)(\/|$)/;
const POST_ADDRESS = /^\/(posts|feed\/update)\//;

/** An address that no page has shows the feed. */
export function pageAt(address: string): string {
  const { pathname, searchParams } = new URL(address, "https://fixture.invalid");
  if (MESSAGING_ADDRESS.test(pathname)) return PAGES.messaging.html;
  if (POST_ADDRESS.test(pathname)) return PAGES["single-post"].html;
  const wanted = Object.entries(PAGES).find(([name]) => name === searchParams.get("fixture"));
  return (wanted?.[1] ?? PAGES.feed).html;
}
