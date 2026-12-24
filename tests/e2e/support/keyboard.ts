import type { Locator, Page } from "@playwright/test";

const STEPS_MAX_COUNT = 80;

/** The name of the control that has the focus, also inside Luddy's roots (open in this build). */
const focusedName = (page: Page) =>
  page.evaluate(() => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    if (!active) return "";
    const root = active.getRootNode() as Document | ShadowRoot;
    const ids = active.getAttribute("aria-labelledby")?.split(" ") ?? [];
    // As browsers do: a label of the element counts only without `aria-labelledby`.
    const labels =
      ids.length > 0
        ? ids.map((id) => root.getElementById(id))
        : [...((active as Partial<HTMLInputElement>).labels ?? [])];
    const words = labels.map((label) => label?.textContent.trim()).filter(Boolean);
    return active.getAttribute("aria-label") ?? (words.join(" ") || active.textContent.trim());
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

/** Goes to the control with Tab and presses a key on it. Enter works on every button and link. */
export async function pressOn(page: Page, name: string, key = "Enter"): Promise<void> {
  await tabTo(page, name);
  await page.keyboard.press(key);
}

/** Presses Tab until the element has the focus. */
export async function tabUntil(page: Page, element: Locator): Promise<void> {
  for (let step = 0; step < STEPS_MAX_COUNT; step += 1) {
    if (await element.evaluate((one) => one === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`The Tab key does not reach ${String(element)}`);
}
