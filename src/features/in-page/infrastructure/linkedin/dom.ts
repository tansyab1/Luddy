/**
 * The only way the adapter touches the page's elements.
 *
 * A form field or a picture can be named after a function: in a page with `<input name="closest">`,
 * `form.closest` is that field, also for an extension. So nothing is read from an element itself;
 * everything comes from the prototype. It is looked up at each call, which lets a test watch it.
 */
type Method = (...values: unknown[]) => unknown;

const read = (owner: object, name: string, from: Node | Range) =>
  Reflect.get(owner, name, from) as unknown;
const call = (owner: object, name: string, on: Node, ...values: unknown[]) =>
  Reflect.apply(Reflect.get(owner, name) as Method, on, values);

const prototypeOf = (root: Element | Document) =>
  root instanceof Document ? Document.prototype : Element.prototype;

// Search
export const all = (root: Element | Document, selector: string) =>
  call(prototypeOf(root), "querySelectorAll", root, selector) as NodeListOf<Element>;
export const first = (root: Element | Document, selector: string) =>
  call(prototypeOf(root), "querySelector", root, selector) as Element | null;
export const closest = (element: Element, selector: string) =>
  call(Element.prototype, "closest", element, selector) as Element | null;
export const matches = (element: Element, selector: string) =>
  call(Element.prototype, "matches", element, selector) as boolean;

/** The first `max` matches. A page can have any number of them. */
export function some(root: Element | Document, selector: string, max: number): Element[] {
  const found = all(root, selector);
  return Array.from({ length: Math.min(found.length, max) }, (_, index) => found[index]).filter(
    (one) => one !== undefined,
  );
}

// Position in the tree
export const contains = (outer: Node, inner: Node) =>
  call(Node.prototype, "contains", outer, inner) as boolean;
/** In the order of the page. An element does not come before what it holds. */
export const isBefore = (one: Node, other: Node) =>
  (call(Node.prototype, "compareDocumentPosition", one, other) as number) ===
  Node.DOCUMENT_POSITION_FOLLOWING;
export const isConnected = (node: Node) => read(Node.prototype, "isConnected", node) as boolean;
export const firstChild = (node: Node) => read(Node.prototype, "firstChild", node) as Node | null;
export const nextSibling = (node: Node) => read(Node.prototype, "nextSibling", node) as Node | null;
export const parentElement = (node: Node) =>
  read(Node.prototype, "parentElement", node) as Element | null;
export const childElements = (element: Element) =>
  read(Element.prototype, "children", element) as HTMLCollection;

// What an element says about itself. An attribute is not text of the page.
export const attribute = (element: Element, name: string) =>
  call(Element.prototype, "getAttribute", element, name) as string | null;
export const tagName = (element: Element) =>
  read(Element.prototype, "localName", element) as string;

// Text. Only `text.ts` and `composer.ts` use these, and only after the user has activated Luddy.
export const textLength = (text: CharacterData) =>
  read(CharacterData.prototype, "length", text) as number;
/** Never more than `max` characters, however long the text is. */
export const textStart = (text: CharacterData, max: number) =>
  call(CharacterData.prototype, "substringData", text, 0, max) as string;

export const valueOf = (area: HTMLTextAreaElement) =>
  read(HTMLTextAreaElement.prototype, "value", area) as string;

// Layout
export const heightsOf = (element: Element) => ({
  shown: read(Element.prototype, "clientHeight", element) as number,
  whole: read(Element.prototype, "scrollHeight", element) as number,
});
export const isShown = (element: Element) =>
  call(Element.prototype, "checkVisibility", element, {
    checkOpacity: true,
    checkVisibilityCSS: true,
  }) as boolean;
export const boxOf = (element: Element) =>
  call(Element.prototype, "getBoundingClientRect", element) as DOMRect;
/** What a person sees at this point of the window. */
export const elementAt = (x: number, y: number) =>
  call(Document.prototype, "elementFromPoint", document, x, y) as Element | null;

// The only two things that the adapter does to the page (R-007)
export const activeElement = () =>
  read(Document.prototype, "activeElement", document) as Element | null;
export const giveFocus = (element: HTMLElement) =>
  void call(HTMLElement.prototype, "focus", element, { preventScroll: true });
/** The editor sees it as typed text. False if it goes nowhere. */
export const insertAsTyped = (text: string) =>
  call(Document.prototype, "execCommand", document, "insertText", false, text) as boolean;
