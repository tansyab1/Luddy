/**
 * An element of Luddy in LinkedIn's page (design-system §8). The page can see that it is there. It
 * can neither look inside nor change how that looks (NR-104).
 */
import { BUILD_MODE } from "@/shared/config/build-parts";
import { MARK_GLYPH, MARK_RADIUS, MARK_SIZE, MARK_VIEW_BOX } from "@/shared/ui/luddy-mark-shape";
import { isReal } from "./is-real";
import tokens from "@/shared/styles/tokens.in-page.css?inline";

/** Nothing of these is for the page. Its own handlers would take them for something in the post. */
const KEPT_EVENTS = [
  ..."click auxclick dblclick contextmenu mousedown mouseup".split(" "),
  ..."pointerdown pointerup touchstart touchend keydown keypress keyup".split(" "),
  ..."beforeinput input change paste copy cut focusin focusout".split(" "),
  ..."compositionstart compositionupdate compositionend dragstart drop submit".split(" "),
];

const PRIVATE_PREFIX = `--l${crypto.randomUUID().slice(0, 8)}-`;

/**
 * The page can register a variable with `@property`, and that reaches into every shadow root: one
 * without inheritance would take away all of Luddy's colours. So in the page each variable has a name
 * that is new at every start.
 */
const withPrivateNames = (css: string) =>
  css.replace(/(?<![\w\\[-])--(?=[a-z_])/gi, PRIVATE_PREFIX);

/** No rule of the page is stronger than these. */
export const setStyle = (host: HTMLElement, values: Readonly<Record<string, string>>) => {
  for (const [name, value] of Object.entries(values)) {
    host.style.setProperty(name, value, "important");
  }
};

/**
 * The tokens are on an element inside, not on the host: rules of the page for the host would win
 * against `:host`, so a page with its own `--primary` would change Luddy's colours.
 */
export const onTokens = (css: string) => css.replace(/:host(?:\(([^)]*)\))?/g, ".tokens$1");

let tokenSheet: CSSStyleSheet | undefined;
export function sheetOf(css: string): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(withPrivateNames(css));
  return sheet;
}

export type Isolated = Readonly<{
  host: HTMLElement;
  root: ShadowRoot;
  /** Holds everything. The tokens and the theme are here. */
  inside: HTMLElement;
}>;

/**
 * What a script of the page makes up does nothing here (SR-4). A key press on a button arrives as a
 * click of the browser, which counts as real. Must come before every other listener of the element.
 */
export function onlyTrusted(node: EventTarget): void {
  const check = (event: Event) => {
    if (isReal(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of KEPT_EVENTS) node.addEventListener(type, check, { capture: true });
}

/**
 * The host is an element that every browser has. A name of Luddy's own would be one that the page can
 * define first, and then the page could open the closed root (C1 of the review of T-060 to T-064).
 */
export function createIsolated(part: "card" | "trigger", style: CSSStyleSheet): Isolated {
  const host = document.createElement("div");
  host.dataset.luddy = part;
  const root = host.attachShadow({ mode: BUILD_MODE === "e2e" ? "open" : "closed" });
  onlyTrusted(root);
  tokenSheet ??= sheetOf(onTokens(tokens));
  root.adoptedStyleSheets = [tokenSheet, style];
  const inside = document.createElement("div");
  inside.className = "tokens";
  root.append(inside);
  for (const type of KEPT_EVENTS) {
    root.addEventListener(type, (event) => event.stopPropagation());
  }
  return { host, root, inside };
}

/** The mark of design-system §6, for the parts without a framework. */
export function createMark(): Element {
  const draw = (name: string, attributes: Readonly<Record<string, string>>) => {
    const shape = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, value);
    return shape;
  };
  const mark = draw("svg", { viewBox: MARK_VIEW_BOX, "aria-hidden": "true" });
  const size = String(MARK_SIZE);
  mark.append(
    draw("rect", { width: size, height: size, rx: String(MARK_RADIUS) }),
    draw("path", { d: MARK_GLYPH }),
  );
  return mark;
}
