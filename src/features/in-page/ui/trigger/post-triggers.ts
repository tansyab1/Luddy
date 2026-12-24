import type { PageAdapter, Target } from "../../domain/page-adapter";
import type { CardsOfPage, CardTrigger } from "../card/cards";
import { insertAfter, isInPage, movesNothing, nextOf, parentOf } from "./elements";
import { findSlot } from "./placement";
import { isDarkAround } from "./theme";
import { createTriggerView, type TriggerView } from "./trigger-view";

/** A page that keeps throwing the trigger away has the last word. */
const REINSERTIONS_MAX_COUNT = 10;

export type Options = Readonly<{
  adapter: PageAdapter;
  cards: CardsOfPage;
}>;
type Trigger = {
  target: Target;
  readonly view: TriggerView;
  readonly forCard: CardTrigger;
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
  const isStill = () =>
    movesNothing(around, () => {
      if (nextOf(anchor) !== host) insertAfter(anchor, host);
      isInside = view.place(slot, isDarkAround(anchor));
    });
  const isPlaced = () => {
    if (isStill()) return true;
    // Chrome can scroll between the two looks, for example when a card above folds. So try again,
    // from the start if the trigger is new. One that stands already stays, and keeps the focus.
    if (next !== host) host.remove();
    return isStill();
  };
  if (isPlaced() && isInside) trigger.anchor = anchor;
  else host.remove();
}

const setOpen = (trigger: Trigger, isOpen: boolean) => {
  trigger.isOpen = isOpen;
  trigger.view.setOpen(isOpen);
};

/** By the trigger, or because its post is gone. */
const fold = (cards: CardsOfPage, trigger: Trigger) => {
  if (!trigger.isOpen) return;
  setOpen(trigger, false);
  cards.fold(trigger.target);
};

/** The page can use an element again for another post. Its card must not go with it. */
const aimAt = (cards: CardsOfPage, trigger: Trigger, target: Target) => {
  const isOther = trigger.target.identity !== target.identity;
  if (isOther) fold(cards, trigger);
  trigger.target = target;
  if (isOther) trigger.view.setKept(cards.hasDrafts(target));
};

/** What the page shows at this moment. */
const targetsOf = (adapter: PageAdapter, post: Element): ReadonlyMap<Key, Target> => {
  const targets = new Map<Key, Target>();
  for (const target of adapter.findTargets(post)) {
    targets.set(target.kind === "post" ? "post" : target.composer, target);
  }
  return targets;
};

/** The triggers of one post: its own, and one for each open reply box. */
export function createPostTriggers({ adapter, cards }: Options, post: Element) {
  const triggers = new Map<Key, Trigger>();

  const toggle = (key: Key) => {
    const trigger = triggers.get(key);
    // The page can have changed a moment ago, before Luddy has looked again.
    if (!trigger || adapter.classifyPage() === "messaging") return;
    if (trigger.isOpen) return fold(cards, trigger);
    const target = targetsOf(adapter, post).get(key);
    if (!target) return;
    aimAt(cards, trigger, target);
    setOpen(trigger, true);
    cards.open(trigger.target, trigger.forCard);
  };
  const add = (key: Key, target: Target): Trigger => {
    const view = createTriggerView({ kind: target.kind, onActivate: () => toggle(key) });
    const { host, focus, setKept } = view;
    const forCard = { host, focus, setKept, fold: () => setOpen(trigger, false) };
    const trigger: Trigger = {
      ...{ target, view, forCard },
      ...{ anchor: null, isOpen: false, reinsertions: 0 },
    };
    setKept(cards.hasDrafts(target));
    triggers.set(key, trigger);
    return trigger;
  };
  const drop = (key: Key, trigger: Trigger) => {
    fold(cards, trigger);
    trigger.view.host.remove();
    triggers.delete(key);
  };
  return {
    update: () => {
      const targets = targetsOf(adapter, post);
      for (const [key, trigger] of [...triggers]) if (!targets.has(key)) drop(key, trigger);
      for (const [key, target] of targets) {
        const trigger = triggers.get(key) ?? add(key, target);
        aimAt(cards, trigger, target);
        show(adapter, trigger);
        if (trigger.isOpen) cards.follow(target, trigger.forCard);
      }
    },
    remove: () => {
      for (const [key, trigger] of [...triggers]) drop(key, trigger);
    },
  };
}
