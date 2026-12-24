import { AppFailure } from "@/shared/messaging/errors";

/** Chrome grants access by origin. */
export const patternOf = (origin: string) => `${origin}/*`;

export const hasAccess = (origin: string): Promise<boolean> =>
  chrome.permissions.contains({ origins: [patternOf(origin)] });

/** Chrome refuses to take back what the extension itself requires, as the build for tests does. */
function isRequired(origin: string): boolean {
  const manifest = chrome.runtime.getManifest() as { host_permissions?: string[] };
  const { protocol, hostname } = new URL(origin);
  const covering = [patternOf(origin), `${protocol}//${hostname}/*`, `${protocol}//*/*`];
  return (manifest.host_permissions ?? []).some((pattern) => covering.includes(pattern));
}

/** Gives back what the user has allowed for one origin. Access that is not there is no error. */
export async function removeAccess(origin: string): Promise<void> {
  if (isRequired(origin) || !(await hasAccess(origin))) return;
  const isRemoved = await chrome.permissions.remove({ origins: [patternOf(origin)] });
  if (!isRemoved) throw new AppFailure({ code: "E9", reason: "access_kept" });
}
