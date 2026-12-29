/**
 * Puts the card into the tab whose user has just opened it, beside the trigger script that is there
 * already (ADR-0007). Never into a frame.
 */
export async function activate(tabId: number): Promise<void> {
  const target = { tabId, frameIds: [0] };
  await chrome.scripting.executeScript({ target, files: ["card.js"] });
}
