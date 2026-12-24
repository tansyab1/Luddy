/**
 * The frame of the card. The trigger script draws it, so that something is there at once; React comes
 * later and fills `body` (NFR-2).
 */
import { common } from "@/shared/i18n/en/common";
import { inPage } from "@/shared/i18n/en/in-page";
import { createIsolated, createMark, onlyTrusted, setStyle, sheetOf } from "../isolated";
import css from "./frame.css?inline";

const MARGIN = "8px 0px";
/** For a bar at the top of the page that cannot be measured (accessibility §2). */
const TOP_INSET_PX = 80;
const GAP_PX = 8;
const text = inPage.card;

type Options = Readonly<{ kind: "post" | "reply"; onClose: () => void }>;
type Look = Readonly<{ isDark: boolean; topInset: number | null }>;

const HOST_STYLE = {
  all: "initial",
  display: "block",
  position: "relative",
  "z-index": "0",
  isolation: "isolate",
  contain: "layout style",
  // For a page that puts its parts side by side.
  flex: "1 0 100%",
  "grid-column": "1 / -1",
  "min-width": "0px",
  margin: MARGIN,
  direction: "ltr",
};

let styles: CSSStyleSheet | undefined;

const create = <Name extends keyof HTMLElementTagNameMap>(name: Name, className = "") => {
  const element = document.createElement(name);
  if (className) element.className = className;
  return element;
};

function createHeader({ kind, onClose }: Options) {
  const header = create("header");
  const brand = create("div", "brand");
  const name = create("span");
  name.textContent = common.productName;
  brand.append(createMark(), name);
  const title = create("h2", "title");
  title.textContent = text.title[kind];
  title.tabIndex = -1;
  const close = create("button", "close");
  close.type = "button";
  close.textContent = common.buttons.close;
  close.setAttribute("aria-label", common.buttons.close);
  close.addEventListener("click", onClose);
  header.append(brand, title, close);
  return { header, title };
}

export function createFrame(options: Options) {
  styles ??= sheetOf(css);
  const { host, root, inside } = createIsolated("card", styles);
  setStyle(host, HOST_STYLE);
  const section = create("section", "card");
  section.setAttribute("aria-label", text.region);
  const { header, title } = createHeader(options);
  const body = create("div");
  // It stays so if a script of the page ever gets hold of the content and moves it out of the root.
  onlyTrusted(body);
  section.append(header, body);
  inside.append(section);
  root.addEventListener("keydown", (event) => {
    // An open question inside keeps the key for itself.
    if (event instanceof KeyboardEvent && event.key === "Escape") options.onClose();
  });

  const note = (words: string, role: "status" | "alert") => {
    const line = create("p", "note");
    line.setAttribute("role", role);
    line.textContent = words;
    body.replaceChildren(line);
  };
  return {
    ...{ host, root, body },
    focusTitle: () => title.focus(),
    /** `mayAct` is asked before each click inside. If it says no, nothing hears of the click. */
    beforeClick: (mayAct: () => boolean) => {
      const check = (event: Event) => {
        if (!mayAct()) event.stopImmediatePropagation();
      };
      root.addEventListener("click", check, { capture: true });
    },
    setLook: ({ isDark, topInset }: Look) => {
      inside.dataset.theme = isDark ? "dark" : "light";
      setStyle(host, { "color-scheme": isDark ? "dark" : "light" });
      title.style.scrollMarginTop = `${(topInset ?? TOP_INSET_PX) + GAP_PX}px`;
    },
    sayReading: () => note(text.reading, "status"),
    sayNotLoaded: () => note(text.notLoaded, "alert"),
    empty: () => body.replaceChildren(),
  };
}

export type Frame = ReturnType<typeof createFrame>;
