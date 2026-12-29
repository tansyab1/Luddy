/**
 * How the adapter recognises things in LinkedIn's page, and the only place with its markup.
 *
 * ASSUMPTION: nobody on this project has seen the real markup (open risk C1). The signals are roles,
 * labels, form semantics, `data-` attributes and structure, in this order (ADR-0007). None is a
 * class name, because those are generated. Until C1 is done, these are guesses that fail safely:
 * something that is not recognised gets no trigger.
 */
import { all, attribute, closest, contains, first, matches, some } from "./dom";

/** Name this version in a report about a page that Luddy does not recognise. */
export const ADAPTER_VERSION = "v1";

export const STRUCTURE_ATTRIBUTES = [
  ..."role contenteditable hidden dir data-urn data-id data-ad-id".split(" "),
  ..."aria-expanded aria-modal aria-label aria-hidden".split(" "),
];

const starting = (attributes: readonly string[], values: readonly string[]) =>
  attributes.flatMap((name) => values.map((value) => `[${name}^="${value}"]`)).join(",");
const labelled = (words: readonly string[]) =>
  words.map((word) => `[aria-label*="${word}" i]`).join(",");
const naming = (words: readonly string[]) =>
  words
    .flatMap((word) => ["data-urn", "data-id"].map((name) => `[${name}*="${word}" i]`))
    .join(",");

const ARTICLE = 'article,[role="article"]';
const POST_ADDRESS = starting(
  ["data-urn", "data-id"],
  ["urn:li:activity:", "urn:li:share:", "urn:li:ugcPost:"],
);
const COMMENT_ADDRESS = starting(["data-urn", "data-id"], ["urn:li:comment:"]);
export const ACTIONS = '[role="group"],[role="toolbar"]';
export const BUTTON = 'button,[role="button"]';
/** Leads to a person or a company. */
export const PROFILE_LINK = starting(["href"], ["/in/", "/company/"])
  .split(",")
  .flatMap((path) => [`a${path}`, `a${path.replace('"/', '"https://www.linkedin.com/')}`])
  .join(",");

export const REGION = 'main,[role="main"],[role="dialog"][aria-modal="true"]';
export const POST_CANDIDATE = `${ARTICLE},${POST_ADDRESS}`;
export const COMMENT_CANDIDATE = `${ARTICLE},${COMMENT_ADDRESS}`;

/**
 * Private messages. One sign is enough here, and too much is the safe side: a dialog that is not
 * modal floats over the page, as a chat window does.
 */
export const MESSAGES = [
  '[role="log"]',
  "aside",
  '[role="complementary"]',
  '[role="dialog"]:not([aria-modal="true"])',
  labelled(["messag", "conversation"]),
  naming(["messag", "conversation"]),
].join(",");
/** Only attributes: whether the visible text says "Promoted" cannot be known without reading it. */
const ADVERTISEMENT = [
  "[data-ad-id]",
  labelled(["advertisement", "promoted", "sponsored"]),
  starting(["data-urn", "data-id"], ["urn:li:sponsored"]),
].join(",");

/**
 * What says that a box is for comments. English only, so it is never the only sign: see
 * `box-owner.ts`.
 */
export const COMMENT_LABEL = `${labelled(["comment"])},[name*="comment" i]`;
/** ASSUMPTION (C1): a post offers Like first and Comment second, in every language. */
export const COMMENT_BUTTON_INDEX = 1;

/** An editor by its form semantics. */
export const EDITOR = [
  '[role="textbox"][contenteditable]:not([contenteditable="false" i])',
  "textarea:not([readonly]):not([disabled])",
].join(",");

/** A post offers at least this many actions. A comment is assumed to have two, Like and Reply. */
const POST_ACTIONS_MIN_COUNT = 3;
const GROUPS_MAX_COUNT = 5;

const hasPostActions = (element: Element) =>
  some(element, ACTIONS, GROUPS_MAX_COUNT).some(
    (group) => all(group, BUTTON).length >= POST_ACTIONS_MIN_COUNT,
  );

/**
 * What the page calls this post or comment. A page can use an element again for another one, and then
 * this changes. Null: the page does not say, so nobody can know whether it is still the same.
 */
export const identityOf = (element: Element): string | null =>
  attribute(element, "data-urn") ?? attribute(element, "data-id");

/** Cheap signals look at the element only. The others search below it, so the caller limits them. */
export const isComment = (element: Element) => matches(element, COMMENT_ADDRESS);
export const hasRole = (element: Element) => matches(element, ARTICLE);
export const hasPostAddress = (element: Element) => matches(element, POST_ADDRESS);
export const hasPostStructure = (element: Element) =>
  first(element, PROFILE_LINK) !== null && hasPostActions(element);

export const isPrivate = (element: Element) => closest(element, MESSAGES) !== null;
export const isAdvertisement = (element: Element) =>
  closest(element, ADVERTISEMENT) !== null || first(element, ADVERTISEMENT) !== null;

/** Role and address must agree on a comment too. One that has only the first is left alone. */
export const isCommentOf = (post: Element, element: Element) =>
  hasRole(element) && isComment(element) && element !== post && contains(post, element);

/** The comment that directly holds an element, or null if the post itself does. */
export function commentAround(post: Element, element: Element): Element | null {
  const holder = closest(element, COMMENT_CANDIDATE);
  return holder && isCommentOf(post, holder) ? holder : null;
}

/** Whether an element belongs to this post and not to one that is quoted inside it. */
export function isOwn(post: Element, element: Element): boolean {
  const holder = closest(element, POST_ADDRESS);
  return contains(post, element) && (!holder || holder === post || contains(holder, post));
}

/** Marks a block of text in one language or direction. Assumed for each text that a person wrote. */
export const TEXT_BLOCK = "[dir]";
/** Inside a text block, but not words of the text. */
export const NOT_TEXT = [
  BUTTON,
  "form,input,select,textarea,[contenteditable]",
  "script,style,template,noscript,iframe,object,svg",
  POST_CANDIDATE,
  COMMENT_ADDRESS,
  MESSAGES,
].join(",");
export const MEDIA = 'img,video,audio,canvas,iframe,object,embed,figure,[role="img"]';
/** Things that take their whole box, also where they look empty. */
export const SOLID = `${BUTTON},input,select,textarea,[contenteditable],svg`;
/** The page's own control that shows the rest of a text. */
export const CLOSED_CONTROL = `:is(${BUTTON})[aria-expanded="false"]`;
export const OPEN_CONTROL = `:is(${BUTTON})[aria-expanded="true"]`;

/** Whether an element belongs to this post or comment itself, not to one that is nested in it. */
export const isDirectly = (holder: Element, element: Element) =>
  closest(element, `${POST_CANDIDATE},${COMMENT_ADDRESS}`) === holder;

/** A second sign beside the kind of the element: it is part of a form, or it has a label. */
export const isLabelledEditor = (element: Element) =>
  closest(element, "form") !== null || Boolean(attribute(element, "aria-label"));
