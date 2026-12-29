import type { Frame, Page } from "@playwright/test";
import { LINKEDIN_ORIGIN } from "./hosts";
import { MOST_TRIES, NETWORK_CHANGED, printNote } from "./set-up";

/** At the start of Playwright's words. An address could hold the same words further on. */
const CHANGED = new RegExp(`^page\\.goto: ${NETWORK_CHANGED} at `);
const LOST_FILE = `Failed to load resource: ${NETWORK_CHANGED}`;
const ERROR_PAGE = "chrome-error://chromewebdata/";
const ERROR_PAGE_LIMIT_MS = 5_000;

type ShownFrame = Pick<Frame, "url"> & Readonly<{ parentFrame: () => object | null }>;
type OnFrame = (name: "framenavigated", listener: (frame: ShownFrame) => void) => unknown;
/** All of a page that an opening needs. */
type Opened = Readonly<{ goto: (address: string) => Promise<unknown>; on: OnFrame; off: OnFrame }>;

/**
 * Playwright reports a failed opening before Chrome shows its own page for the error, and that page
 * would interrupt the next opening. So the error is given back only when Chrome's page is there. If
 * it does not come, the error is thrown. So is every other error.
 */
async function openOnce(page: Opened, address: string): Promise<Error | null> {
  const { promise: isShown, resolve } = Promise.withResolvers<boolean>();
  const look = (frame: ShownFrame) => {
    if (frame.parentFrame() === null && frame.url() === ERROR_PAGE) resolve(true);
  };
  let limit: NodeJS.Timeout | undefined;
  page.on("framenavigated", look);
  try {
    await page.goto(address);
    return null;
  } catch (error) {
    if (!(error instanceof Error && CHANGED.test(error.message))) throw error;
    limit = setTimeout(() => resolve(false), ERROR_PAGE_LIMIT_MS);
    if (!(await isShown)) throw error;
    return error;
  } finally {
    clearTimeout(limit);
    page.off("framenavigated", look);
  }
}

type Note = typeof printNote;

/** `visit` gives back the error of a changed network, and throws every other one. */
async function tryAgain(address: string, note: Note, visit: () => Promise<Error | null>) {
  for (let attempt = 1; ; attempt += 1) {
    const failure = await visit();
    if (!failure) return;
    if (attempt === MOST_TRIES) throw failure;
    const next = `try ${attempt + 1} of ${MOST_TRIES}`;
    note(`[page] The browser reported ${NETWORK_CHANGED} for ${address}: ${next}`);
  }
}

/**
 * Opens a page of the made-up LinkedIn. Other programs on the computer can change its network, and
 * Chrome then drops the opening. Only for this error it is tried again. No record of a request is
 * emptied in between, so a second try can add to what a test counts, but hide nothing.
 */
export const openPage = (page: Opened, address: string, note: Note = printNote): Promise<void> =>
  tryAgain(address, note, () => openOnce(page, address));

/**
 * The same for a page that must report no fault. A visit is made again only if every fault that it
 * brought is a file lost to a change of the network. Any other fault fails at once, with all of them.
 */
export const openWithoutFaults = (
  page: Opened,
  address: string,
  takeFaults: () => readonly string[],
  note: Note = printNote,
): Promise<void> =>
  tryAgain(address, note, async () => {
    const failure = await openOnce(page, address);
    const faults = takeFaults();
    if (faults.length === 0) return failure;
    const error = new Error(`${address} reported:\n${faults.join("\n")}`);
    if (faults.some((one) => one !== LOST_FILE)) throw error;
    return error;
  });

export const openFeed = (page: Page) => openPage(page, `${LINKEDIN_ORIGIN}/feed/`);
