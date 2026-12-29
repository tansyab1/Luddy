/** Long enough for Chrome to have read the text, also on a slow computer. */
const KEEP_MS = 60_000;

/**
 * Hands a text to Chrome as a file, without the permission `downloads` and without the network.
 * False: the file could not be made. What Chrome does with it afterwards is not told to a page.
 */
export function saveText(name: string, text: string): boolean {
  try {
    const address = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    setTimeout(() => URL.revokeObjectURL(address), KEEP_MS);
    const link = document.createElement("a");
    link.href = address;
    link.download = name;
    link.click();
    return true;
  } catch {
    return false;
  }
}
