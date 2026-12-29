import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * The names that `design/tokens.json` adds to Tailwind. Without them tailwind-merge would take
 * `text-display` for a colour and drop it, or keep two sizes on one element.
 */
const mergeClasses = extendTailwindMerge({
  extend: {
    theme: {
      text: ["display"],
      "font-weight": ["regular"],
      leading: ["heading", "ui", "body"],
      tracking: ["display", "heading", "body"],
      shadow: ["card", "overlay"],
      ease: ["standard", "out-expo"],
      container: ["compact", "regular", "wide", "reading"],
      animate: ["skeleton", "progress"],
      spacing: [
        "section",
        "control-sm",
        "control-md",
        "control-lg",
        "trigger-height",
        "trigger-mark",
        "margin-column-width",
        "margin-column-width-compact",
        "verdict-icon-size",
        "draft-min-height",
        "draft-max-height",
      ],
    },
    classGroups: {
      "border-w": [{ border: ["hairline", "focus"] }],
      "outline-w": [{ outline: ["hairline", "focus"] }],
      duration: [{ duration: ["fast", "normal", "slow", "pulse"] }],
      z: [{ z: ["base", "dropdown", "sticky", "overlay", "modal"] }],
    },
  },
});

/** Joins class names. Of two that set the same property, the later one stays. */
export const cn = (...names: ClassValue[]): string => mergeClasses(clsx(names));
