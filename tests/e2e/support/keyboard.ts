import type { Page } from "@playwright/test";

const STEPS_MAX_COUNT = 80;

/** The name of the control that has the focus, also inside Luddy's roots (open in this build). */
const focusedName = (page: Page) =>
  page.evaluate(() => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active?.getAttribute("aria-label") ?? active?.textContent.trim() ?? "";
  });

/** Presses Tab until the control with this name has the focus, as a person without a mouse does. */
export async function tabTo(page: Page, name: string, index = 0): Promise<void> {
  const passed: string[] = [];
  for (let step = 0; step < STEPS_MAX_COUNT; step += 1) {
    await page.keyboard.press("Tab");
    const focused = await focusedName(page);
    passed.push(focused);
    if (passed.filter((one) => one === name).length > index) return;
  }
  throw new Error(`The Tab key does not reach "${name}", only: ${passed.join(", ")}`);
}
