/** The only place that runs axe: every test must measure a page that has come to rest. */
import AxeBuilder from "@axe-core/playwright";
import type { Frame, Page } from "@playwright/test";

/**
 * Waits for every transition and animation of a frame that has an end, also in open shadow roots.
 * One can start when another ends, so it looks again until none is left. Endless ones, such as the
 * skeleton, are no reason to wait.
 */
const settledFrame = (frame: Frame) =>
  frame.evaluate(async () => {
    const rootsIn = (root: Document | ShadowRoot): (Document | ShadowRoot)[] => [
      root,
      ...[...root.querySelectorAll("*")].flatMap(({ shadowRoot }) =>
        shadowRoot ? rootsIn(shadowRoot) : [],
      ),
    ];
    const running = () =>
      rootsIn(document)
        .flatMap((root) => root.getAnimations())
        .filter(
          ({ effect, playState }) =>
            playState !== "finished" && effect?.getComputedTiming().endTime !== Infinity,
        );
    await document.fonts.ready;
    for (let left = running(); left.length > 0; left = running()) {
      // One that is cancelled, for example because its element is gone, is over too.
      await Promise.all(left.map(({ finished }) => finished.catch(() => undefined)));
    }
  });

/** Colours fade for a moment after a change. axe and a picture must see the end of it. */
export async function settled(page: Page): Promise<void> {
  await Promise.all(page.frames().map(settledFrame));
}

/**
 * What axe finds once nothing moves any more. `within` looks at a part only, such as Luddy's own
 * elements in a page whose own faults do not count.
 */
export async function violationsOf(page: Page, within?: string) {
  await settled(page);
  const axe = new AxeBuilder({ page });
  const { violations } = await (within ? axe.include(within) : axe).analyze();
  return violations.map(({ id, impact, nodes }) => ({
    impact,
    text: `${id}: ${nodes.map(({ html }) => html).join(" ")}`,
    /** Selectors. Those of an element in a shadow root begin with its host. */
    where: nodes.map(({ target }) => target.flat().join(" ")).join(", "),
  }));
}
