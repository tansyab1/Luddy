/**
 * Looks into Luddy's closed shadow roots with the debugger, which no page can do. Only for the
 * production build: the `e2e` build has open roots, so that Playwright finds everything by itself.
 */
import type { CDPSession, Page } from "@playwright/test";

type Node = Awaited<ReturnType<typeof readTree>>;

async function readTree(session: CDPSession) {
  const { root } = await session.send("DOM.getDocument", { depth: -1, pierce: true });
  return root;
}

const attributeOf = ({ attributes = [] }: Node, name: string) => {
  const index = attributes.findIndex((one, at) => at % 2 === 0 && one === name);
  return index < 0 ? null : (attributes[index + 1] ?? null);
};
const childrenOf = (node: Node) => [...(node.children ?? []), ...(node.shadowRoots ?? [])];
const textOf = (node: Node): string =>
  node.nodeType === 3 ? node.nodeValue : childrenOf(node).map(textOf).join("");
const below = (node: Node): Node[] => [node, ...childrenOf(node).flatMap(below)];

/** Everything inside closed roots that the page's own scripts could have wished to see. */
async function insideOf(session: CDPSession): Promise<Node[]> {
  return below(await readTree(session))
    .flatMap(({ shadowRoots = [] }) => shadowRoots)
    .filter(({ shadowRootType }) => shadowRootType === "closed")
    .flatMap(below);
}

async function withSession<Result>(
  page: Page,
  work: (session: CDPSession) => Promise<Result>,
): Promise<Result> {
  const session = await page.context().newCDPSession(page);
  try {
    return await work(session);
  } finally {
    await session.detach();
  }
}

const isNamed = (node: Node, label: string) =>
  node.localName === "button" &&
  (textOf(node).trim() === label || attributeOf(node, "aria-label") === label);

/** The names of the buttons that are inside now. */
export const buttonsInside = (page: Page) =>
  withSession(page, async (session) =>
    (await insideOf(session))
      .filter(({ localName }) => localName === "button")
      .map((node) => attributeOf(node, "aria-label") ?? textOf(node).trim()),
  );

export const textInside = (page: Page) =>
  withSession(page, async (session) =>
    (await insideOf(session))
      .filter(({ localName }) => localName === "section")
      .map(textOf)
      .join("\n"),
  );

/** A real click with the mouse on the button of this name. False: there is none now. */
export const clickInside = (page: Page, label: string, index = 0) =>
  withSession(page, async (session) => {
    const node = (await insideOf(session)).filter((one) => isNamed(one, label))[index];
    if (!node) return false;
    const { backendNodeId } = node;
    await session.send("DOM.scrollIntoViewIfNeeded", { backendNodeId });
    const { model } = await session.send("DOM.getBoxModel", { backendNodeId });
    const [left = 0, top = 0, , , right = 0, bottom = 0] = model.content;
    await page.mouse.click((left + right) / 2, (top + bottom) / 2);
    return true;
  });

/** Focus on the button of this name, then a real key press. */
export const pressEnterOn = (page: Page, label: string) =>
  withSession(page, async (session) => {
    const node = (await insideOf(session)).find((one) => isNamed(one, label));
    if (!node) return false;
    await session.send("DOM.focus", { backendNodeId: node.backendNodeId });
    await page.keyboard.press("Enter");
    return true;
  });
