import { parentOf } from "./elements";

const ANCESTORS_MAX_COUNT = 60;
const DARK_BELOW_LUMINANCE = 0.18;
const RGB = /^rgba?\((\d+(?:\.\d+)?), (\d+(?:\.\d+)?), (\d+(?:\.\d+)?)(?:, (\d*\.?\d+))?\)$/;

const linear = (channel: number) => {
  const share = channel / 255;
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
};
const prefersDark = () => {
  const { matches: isDark } = matchMedia("(prefers-color-scheme: dark)");
  return isDark;
};

/**
 * Whether the page is dark around an element. LinkedIn has a theme of its own, so the setting of the
 * system counts only where the page gives no colour that can be read.
 */
export function isDarkAround(element: Element): boolean {
  let one: Element | null = element;
  for (let count = 0; one && count < ANCESTORS_MAX_COUNT; count += 1) {
    const colour = getComputedStyle(one).backgroundColor;
    const [, red, green, blue, alpha = "1"] = RGB.exec(colour) ?? [];
    if (red === undefined) return prefersDark();
    if (Number(alpha) >= 0.5) {
      const luminance =
        0.2126 * linear(Number(red)) +
        0.7152 * linear(Number(green)) +
        0.0722 * linear(Number(blue));
      return luminance < DARK_BELOW_LUMINANCE;
    }
    one = parentOf(one);
  }
  // No colour at all: Chrome paints white, unless the page has said that it can be dark.
  return getComputedStyle(document.documentElement).colorScheme.includes("dark") && prefersDark();
}
