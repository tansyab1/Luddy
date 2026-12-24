/** The one control that Luddy adds to the page, without a framework or a font (NFR-1). */
import { inPage } from "@/shared/i18n/en/in-page";
import { createIsolated, createMark, setStyle, sheetOf } from "../isolated";
import type { Slot } from "./placement";
import css from "./trigger.css?inline";

const TAG = "luddy-trigger";
const ROUNDING_PX = 1;

export type TriggerView = Readonly<{
  host: HTMLElement;
  /** The host must be in the page. False if the trigger does not end up inside the free place. */
  place: (slot: Slot, isDark: boolean) => boolean;
  setOpen: (isOpen: boolean) => void;
  /** Drafts wait behind this trigger. */
  setKept: (isKept: boolean) => void;
  focus: () => void;
}>;
type Options = Readonly<{ kind: "post" | "reply"; onActivate: () => void }>;

let styles: CSSStyleSheet | undefined;

function createButton({ onActivate }: Options): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-expanded", "false");
  button.append(createMark(), document.createElement("span"));
  button.addEventListener("click", (event) => {
    if (event.isTrusted) onActivate();
  });
  return button;
}

/**
 * Without `left` and `top` the trigger stands where it would be without `position`: right after its
 * neighbour. It is moved from there, so it stays with its post when something above that grows.
 */
function moveTo(host: HTMLElement, place: Readonly<{ left: number; top: number }>): void {
  setStyle(host, { translate: "none" });
  const start = host.getBoundingClientRect();
  setStyle(host, { translate: `${place.left - start.left}px ${place.top - start.top}px` });
}

/** What the button says, in words that fit into its place. */
function createLabel(host: HTMLElement, button: HTMLButtonElement, kind: Options["kind"]) {
  let slot: Slot | null = null;
  let [isOpen, isKept] = [false, false];
  const widthOf = () => host.getBoundingClientRect().width;
  const setLabel = () => {
    const { label, kept } = inPage.trigger;
    const isWaiting = isKept && !isOpen;
    button.setAttribute("aria-label", isWaiting ? kept : inPage.trigger[kind]);
    button.lastElementChild?.replaceChildren(isWaiting ? kept : label);
    button.className = slot?.form ?? "";
    // The longer words may need more than the free place.
    if (slot && widthOf() > slot.right - slot.left) button.className = "compact";
    button.classList.toggle("kept", isWaiting);
  };
  /** The trigger stays at its end of the place when its words change. */
  const change = () => {
    const { left, right, top } = host.getBoundingClientRect();
    setLabel();
    if (!slot) return;
    const { width } = host.getBoundingClientRect();
    moveTo(host, { left: slot.isAtLeft ? left : right - width, top });
  };
  return {
    placeIn: (next: Slot) => {
      slot = next;
      setLabel();
    },
    setOpen: (next: boolean) => {
      isOpen = next;
      if (isKept) change();
    },
    setKept: (next: boolean) => {
      isKept = next;
      change();
    },
  };
}

/** Null if the page has made the element its own. */
export function createTriggerView(options: Options): TriggerView | null {
  styles ??= sheetOf(css);
  const isolated = createIsolated(TAG, styles);
  if (!isolated) return null;
  const { host, inside } = isolated;
  // Out of the flow, so it moves nothing.
  setStyle(host, { all: "initial", position: "absolute", contain: "layout style", "z-index": "0" });
  const button = createButton(options);
  inside.append(button);

  const label = createLabel(host, button, options.kind);
  label.setKept(false);

  return {
    host,
    place: (next, isDark) => {
      inside.dataset.theme = isDark ? "dark" : "light";
      label.placeIn(next);
      const { width } = host.getBoundingClientRect();
      moveTo(host, { left: next.isAtLeft ? next.left : next.right - width, top: next.top });
      const end = host.getBoundingClientRect();
      return (
        end.left >= next.left - ROUNDING_PX &&
        end.right <= next.right + ROUNDING_PX &&
        Math.abs(end.top - next.top) <= ROUNDING_PX
      );
    },
    setOpen: (isOpen) => {
      button.setAttribute("aria-expanded", String(isOpen));
      label.setOpen(isOpen);
    },
    setKept: label.setKept,
    focus: () => button.focus(),
  };
}
