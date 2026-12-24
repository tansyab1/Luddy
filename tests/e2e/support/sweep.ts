/**
 * What the accessibility plan asks of every screen, beside the rules of axe: size of targets, visible
 * focus, larger text, forced colours and reduced motion. Each function returns what is wrong.
 */
import type { Page } from "@playwright/test";
import { settled } from "./axe";
import { overflowOf } from "./screens";

const TARGET_MIN_PX = 24;
const STEPS_MAX_COUNT = 90;

/** `within` is the host of Luddy's own part in a page that is not Luddy's. */
type Options = Readonly<{ within?: string }>;

/** Controls smaller than 24 by 24 px. A link inside a sentence is exempt (WCAG 2.5.8). */
export const smallTargets = (page: Page, { within }: Options = {}) =>
  page.evaluate(
    ([least, host]) => {
      // Chrome 116 knows only the first two names.
      const VISIBLE = {
        checkOpacity: true,
        checkVisibilityCSS: true,
        opacityProperty: true,
        visibilityProperty: true,
      };
      const root = host ? document.querySelector(host)?.shadowRoot : document;
      const query =
        "a[href], button, input, select, textarea, summary, [role=radio], [tabindex='0']";
      return (
        [...(root?.querySelectorAll<HTMLElement>(query) ?? [])]
          .filter((one) => one.checkVisibility(VISIBLE))
          // The link that skips to the content is shown only while it has the focus.
          .filter((one) => !one.matches(".sr-only"))
          .filter((one) => {
            const isInSentence =
              one.matches("a") &&
              [...(one.parentElement?.childNodes ?? [])].some(
                (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
              );
            return !isInSentence;
          })
          .map((one) => {
            // A label is part of the target of its field.
            const label = (one as HTMLInputElement).labels?.[0];
            const boxes = [one, ...(label ? [label] : [])].map((each) =>
              each.getBoundingClientRect(),
            );
            const [width, height] = [
              Math.max(...boxes.map((box) => box.width)),
              Math.max(...boxes.map((box) => box.height)),
            ];
            return { name: one.outerHTML.slice(0, 120), width, height };
          })
          .filter(({ width, height }) => Math.min(width, height) < least)
          .map(({ name, width, height }) => `${width.toFixed(1)} x ${height.toFixed(1)}: ${name}`)
      );
    },
    [TARGET_MIN_PX, within] as const,
  );

/** Goes through the page with Tab. Returns each control whose focus nobody can see. */
export async function unseenFocus(page: Page): Promise<{ stops: number; unseen: string[] }> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const unseen: string[] = [];
  const seen = new Set<string>();
  for (let step = 0; step < STEPS_MAX_COUNT; step += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active || active === document.body) return null;
      const all = [...document.querySelectorAll("*")];
      const isRinged = (one: Element) => {
        const { outlineStyle, outlineWidth } = getComputedStyle(one);
        return outlineStyle !== "none" && Number.parseFloat(outlineWidth) >= 2;
      };
      // A choice can show the focus of its field on the whole row.
      const shown = [active, active.parentElement, active.closest("label")];
      const box = active.getBoundingClientRect();
      return {
        place: String(all.indexOf(active)),
        html: active.outerHTML.slice(0, 120),
        isSeen: shown.some((one) => one && isRinged(one)) && box.width > 1 && box.height > 1,
      };
    });
    // After the last control the focus leaves the page, or starts again.
    if (!stop || seen.has(stop.place)) break;
    seen.add(stop.place);
    if (!stop.isSeen) unseen.push(stop.html);
  }
  return { stops: seen.size, unseen };
}

/** Text of 200 %: nothing scrolls sideways, and no text is cut off without a way to see it. */
export async function cutOffAtDoubleSize(page: Page): Promise<string[]> {
  const style = await page.addStyleTag({ content: ":root { font-size: 200% !important; }" }).catch(
    // Luddy's policy allows inline styles, so this is another page's.
    () => null,
  );
  await settled(page);
  const sideways = await overflowOf(page);
  const cut = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((one) => one.checkVisibility() && one.innerText?.trim())
      // Only for screen readers, so there is nothing to cut off.
      .filter((one) => !one.closest(".sr-only"))
      .filter((one) => {
        const { overflowX, overflowY, webkitLineClamp } = getComputedStyle(one);
        // An excerpt ends with "…" at every size. Its whole text is behind a button beside it.
        if (webkitLineClamp !== "none") return false;
        const isCut = (overflow: string, has: number, shows: number) =>
          /hidden|clip/.test(overflow) && has > shows + 1;
        return (
          one.clientWidth > 1 &&
          (isCut(overflowX, one.scrollWidth, one.clientWidth) ||
            isCut(overflowY, one.scrollHeight, one.clientHeight))
        );
      })
      .map((one) => one.outerHTML.slice(0, 140)),
  );
  await style?.evaluate((one) => (one as HTMLElement).remove());
  return [...(sideways > 0 ? [`scrolls sideways by ${sideways} px`] : []), ...cut];
}

/** Whatever still moves for somebody who asked for less motion. */
export async function motionLeft(page: Page): Promise<string[]> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Long enough for what a change of the setting itself sets off.
  await page.waitForTimeout(100);
  const moving = await page.evaluate(() =>
    document
      .getAnimations()
      .filter(({ playState }) => playState === "running")
      .map((one) => {
        const { target } = one.effect as KeyframeEffect;
        return (target as HTMLElement | null)?.outerHTML.slice(0, 120) ?? "no element";
      }),
  );
  await page.emulateMedia({ reducedMotion: null });
  return moving;
}

/** With forced colours: controls that have neither a border nor a text, so that they are gone. */
export async function lostInForcedColors(page: Page): Promise<string[]> {
  await page.emulateMedia({ forcedColors: "active" });
  const lost = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("button, input, select, textarea, [role=radio]")]
      .filter((one) => one.checkVisibility())
      .filter((one) => {
        const { borderTopWidth, borderTopStyle, borderTopColor } = getComputedStyle(one);
        const { backgroundColor } = getComputedStyle(document.body);
        const hasBorder =
          Number.parseFloat(borderTopWidth) > 0 &&
          borderTopStyle !== "none" &&
          borderTopColor !== backgroundColor;
        return !hasBorder && !one.innerText?.trim() && !one.querySelector("svg");
      })
      .map((one) => one.outerHTML.slice(0, 140)),
  );
  return lost;
}
