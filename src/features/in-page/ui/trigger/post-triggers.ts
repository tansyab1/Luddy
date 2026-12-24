import type { PageAdapter, Target } from "../../domain/page-adapter";
import { insertAfter, isInPage, movesNothing, nextOf, parentOf } from "./elements";
import { findSlot } from "./placement";
import { isDarkAround } from "./theme";
import { createTriggerView, type TriggerView } from "./trigger-view";

/** A page that keeps throwing the trigger away has the last word. */
const REINSERTIONS_MAX_COUNT = 10;

export type Options = Readonly<{
  adapter: PageAdapter;
  onToggle: (target: Target, isOpen: boolean) => void;
}>;
type Trigger = {
  target: Target;
  readonly view: TriggerView;
  /** What the trigger stands after, or null while it is not in the page. */
  anchor: Element | null;
  isOpen: boolean;
  reinsertions: number;
};
type Key = "post" | Element;

/** Puts the trigger into free space, or takes it out of the page. */
function show(adapter: PageAdapter, trigger: Trigger): void {
  const { target, view } = trigger;
  const { host } = view;
  if (trigger.anchor && isInPage(trigger.anchor) && !isInPage(host)) trigger.reinsertions += 1;
  const mayStand = trigger.reinsertions <= REINSERTIONS_MAX_COUNT;
  const room = mayStand ? adapter.findRoom(target, host) : null;
  const slot = room && findSlot(room);
  trigger.anchor = null;
  if (!room || !slot) return host.remove();
  const { anchor } = room;
  const next = nextOf(anchor);
  const around = [anchor, parentOf(anchor), next].filter(
    (one): one is Element => one !== null && one !== host,
  );
  let isInside = false;
  // The rules of the page can depend on what follows what, so inserting can move something.
  const isStill = movesNothing(around, () => {
    if (next !== host) insertAfter(anchor, host);
    isInside = view.place(slot, isDarkAround(anchor));
  });
  if (isStill && isInside) trigger.anchor = anchor;
  else host.remove();
}

/** The triggers of one post: its own, and one for each open reply box. */
export function createPostTriggers({ adapter, onToggle }: Options, post: Element) {
  const triggers = new Map<Key, Trigger>();

  const toggle = (key: Key) => {
    const trigger = triggers.get(key);
    // The address can have changed a moment ago, before Luddy has looked again.
    if (!trigger || adapter.classifyPage() === "messaging") return;
    trigger.isOpen = !trigger.isOpen;
    trigger.view.setOpen(trigger.isOpen);
    onToggle(trigger.target, trigger.isOpen);
  };
  const add = (key: Key, target: Target): Trigger | null => {
    const view = createTriggerView({ kind: target.kind, onActivate: () => toggle(key) });
    if (!view) return null;
    const trigger = { target, view, anchor: null, isOpen: false, reinsertions: 0 };
    triggers.set(key, trigger);
    return trigger;
  };
  return {
    update: () => {
      const targets = new Map<Key, Target>();
      for (const target of adapter.findTargets(post)) {
        targets.set(target.kind === "post" ? "post" : target.composer, target);
      }
      for (const [key, { view }] of triggers) {
        if (targets.has(key)) continue;
        view.host.remove();
        triggers.delete(key);
      }
      for (const [key, target] of targets) {
        const trigger = triggers.get(key) ?? add(key, target);
        if (!trigger) continue;
        trigger.target = target;
        show(adapter, trigger);
      }
    },
    remove: () => {
      for (const { view } of triggers.values()) view.host.remove();
      triggers.clear();
    },
  };
}
