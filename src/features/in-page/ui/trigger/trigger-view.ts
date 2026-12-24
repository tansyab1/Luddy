/**
 * The one control that Luddy adds to the page, without a framework or a font (NFR-1). The page can
 * see that the element is there. It can neither look inside nor activate it (NR-104).
 */
import { BUILD_MODE } from "@/shared/config/build-parts";
import { inPage } from "@/shared/i18n/en/in-page";
import tokens from "@/shared/styles/tokens.in-page.css?inline";
import type { Slot } from "./placement";
import css from "./trigger.css?inline";

const TAG = "luddy-trigger";
const ROUNDING_PX = 1;
/** Nothing of these is for the page. Its own handlers would take them for clicks on the post. */
const KEPT_EVENTS = [
  ..."click auxclick dblclick contextmenu mousedown mouseup".split(" "),
  ..."pointerdown pointerup touchstart touchend keydown keypress keyup".split(" "),
];

export type TriggerView = Readonly<{
  host: HTMLElement;
  /** The host must be in the page. False if the trigger does not end up inside the free place. */
  place: (slot: Slot, isDark: boolean) => boolean;
  setOpen: (isOpen: boolean) => void;
}>;
type Options = Readonly<{ kind: "post" | "reply"; onActivate: () => void }>;

let styles: CSSStyleSheet | undefined;
/**
 * The tokens are on an element inside, not on the host: rules of the page for the host would win
 * against `:host`, so a page with its own `--primary` would change Luddy's colours.
 */
function sharedStyles(): CSSStyleSheet {
  if (!styles) {
    styles = new CSSStyleSheet();
    styles.replaceSync(tokens.replace(/:host(?:\(([^)]*)\))?/g, ".tokens$1") + css);
  }
  return styles;
}

function createMark(): Element {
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

function createButton({ kind, onActivate }: Options): HTMLButtonElement {
  const button = document.createElement("button");
  const word = document.createElement("span");
  word.textContent = inPage.trigger.label;
  button.type = "button";
  button.setAttribute("aria-label", inPage.trigger[kind]);
  button.setAttribute("aria-expanded", "false");
  button.append(createMark(), word);
  button.addEventListener("click", (event) => {
    if (event.isTrusted) onActivate();
  });
  return button;
}

/** Out of the flow, so it moves nothing. No rule of the page is stronger than these. */
const setStyle = (host: HTMLElement, values: Readonly<Record<string, string>>) => {
  for (const [name, value] of Object.entries(values)) {
    host.style.setProperty(name, value, "important");
  }
};

/** Null if the page has made the element its own. */
export function createTriggerView(options: Options): TriggerView | null {
  const host = document.createElement(TAG);
  let root: ShadowRoot;
  try {
    root = host.attachShadow({ mode: BUILD_MODE === "e2e" ? "open" : "closed" });
  } catch {
    return null;
  }
  setStyle(host, { all: "initial", position: "absolute", contain: "layout style", "z-index": "0" });
  root.adoptedStyleSheets = [sharedStyles()];
  const inside = document.createElement("div");
  inside.className = "tokens";
  const button = createButton(options);
  inside.append(button);
  root.append(inside);
  for (const type of KEPT_EVENTS) {
    root.addEventListener(type, (event) => event.stopPropagation());
  }

  const place = (slot: Slot, isDark: boolean) => {
    inside.dataset.theme = isDark ? "dark" : "light";
    button.className = slot.form;
    setStyle(host, { left: "0px", top: "0px" });
    const start = host.getBoundingClientRect();
    const left = slot.isAtLeft ? slot.left : slot.right - start.width;
    setStyle(host, { left: `${left - start.left}px`, top: `${slot.top - start.top}px` });
    const end = host.getBoundingClientRect();
    return (
      end.left >= slot.left - ROUNDING_PX &&
      end.right <= slot.right + ROUNDING_PX &&
      Math.abs(end.top - slot.top) <= ROUNDING_PX
    );
  };
  const setOpen = (isOpen: boolean) => button.setAttribute("aria-expanded", String(isOpen));
  return { host, place, setOpen };
}
