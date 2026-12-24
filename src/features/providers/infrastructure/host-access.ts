import { AppFailure } from "@/shared/messaging/errors";

/** Chrome grants access by origin. */
export const patternOf = (origin: string) => `${origin}/*`;

export const hasAccess = (origin: string): Promise<boolean> =>
  chrome.permissions.contains({ origins: [patternOf(origin)] });

/** Chrome refuses to take back what the extension itself requires, as the build for tests does. */
function isRequired(address: string): boolean {
  const manifest = chrome.runtime.getManifest() as { host_permissions?: string[] };
  // A pattern can be read as an address too: its path is `*`.
  const { protocol, hostname, origin } = new URL(address);
  const covering = [patternOf(origin), `${protocol}//${hostname}/*`, `${protocol}//*/*`];
  return (manifest.host_permissions ?? []).some((pattern) => covering.includes(pattern));
}

async function giveBack(pattern: string): Promise<void> {
  const isRemoved = await chrome.permissions.remove({ origins: [pattern] });
  if (!isRemoved) throw new AppFailure({ code: "E9", reason: "access_kept" });
}

/** Gives back every site access that the user has given, whatever it was for (architecture §6). */
export async function removeAllAccess(): Promise<void> {
  const { origins = [] } = await chrome.permissions.getAll();
  for (const pattern of origins) {
    if (!isRequired(pattern)) await giveBack(pattern);
  }
}

/** Gives back what the user has allowed for one origin. Access that is not there is no error. */
export async function removeAccess(origin: string): Promise<void> {
  if (!isRequired(origin) && (await hasAccess(origin))) await giveBack(patternOf(origin));
}
