/**
 * Puts the card into the tab whose user has just opened it, beside the trigger script that is there
 * already (ADR-0007). Never into a frame.
 */
export async function activate(tabId: number): Promise<void> {
  const inject = (file: string) =>
    chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: [file] });
  await inject("card.js");
  // Nobody waits for the font. Without it the card uses one of the system.
  inject("font.js").catch(() => undefined);
}
