/**
 * An element of Luddy in LinkedIn's page (design-system §8). The page can see that it is there. It
 * can neither look inside nor change how that looks (NR-104).
 */
import { BUILD_MODE } from "@/shared/config/build-parts";
import tokens from "@/shared/styles/tokens.in-page.css?inline";

/** Nothing of these is for the page. Its own handlers would take them for something in the post. */
const KEPT_EVENTS = [
  ..."click auxclick dblclick contextmenu mousedown mouseup".split(" "),
  ..."pointerdown pointerup touchstart touchend keydown keypress keyup".split(" "),
  ..."beforeinput input change paste copy cut focusin focusout".split(" "),
  ..."compositionstart compositionupdate compositionend dragstart drop".split(" "),
];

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
  sheet.replaceSync(css);
  return sheet;
}

export type Isolated = Readonly<{
  host: HTMLElement;
  root: ShadowRoot;
  /** Holds everything. The tokens and the theme are here. */
  inside: HTMLElement;
}>;

/** Null if the page has made the element its own. */
export function createIsolated(tag: string, style: CSSStyleSheet): Isolated | null {
  const host = document.createElement(tag);
  let root: ShadowRoot;
  try {
    root = host.attachShadow({ mode: BUILD_MODE === "e2e" ? "open" : "closed" });
  } catch {
    return null;
  }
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
  const mark = draw("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
  mark.append(
    draw("rect", { width: "24", height: "24", rx: "5" }),
    draw("path", { d: "M8 5.5v12h7.5" }),
    draw("circle", { cx: "16", cy: "7", r: "2" }),
  );
  return mark;
}
