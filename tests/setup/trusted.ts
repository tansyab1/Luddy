/**
 * Events as only a browser can make them. jsdom has no way to do that, so a test takes `isMarked` in
 * place of the question whether an event is real.
 */
const marked = new WeakSet<Event>();

export function trusted<One extends Event>(event: One): One {
  marked.add(event);
  return event;
}
export const isMarked = (event: Event): boolean => marked.has(event);
