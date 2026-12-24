/**
 * What the trigger needs from elements of the page. It goes through the prototypes, because a form
 * field named "after" hides the function of its form.
 */
const read = (owner: object, name: string, on: Node): unknown => Reflect.get(owner, name, on);
const call = (owner: object, name: string, on: Node, ...values: unknown[]): unknown =>
  Reflect.apply(Reflect.get(owner, name) as (...values: unknown[]) => unknown, on, values);

export const nextOf = (element: Element) =>
  read(Element.prototype, "nextElementSibling", element) as Element | null;
export const parentOf = (element: Element) =>
  read(Node.prototype, "parentElement", element) as Element | null;
export const isInPage = (node: Node) => read(Node.prototype, "isConnected", node) as boolean;
export const boxOf = (element: Element) =>
  call(Element.prototype, "getBoundingClientRect", element) as DOMRect;
export const insertAfter = (anchor: Element, element: Element) =>
  void call(Element.prototype, "after", anchor, element);

const SIDES = ["left", "top", "right", "bottom"] as const;
const MOVED_PX = 0.5;

/** Makes a change and says whether every element is still where it was. */
export function movesNothing(around: readonly Element[], change: () => void): boolean {
  const before = around.map(boxOf);
  change();
  return around.every((element, index) => {
    const [now, then] = [boxOf(element), before[index]];
    return then && SIDES.every((side) => Math.abs(now[side] - then[side]) <= MOVED_PX);
  });
}
