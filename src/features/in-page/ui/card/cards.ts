/**
 * The cards of the page: one can be open (AC-028c). A card belongs to a post or comment by the name
 * that the page has for it, not by its element. So drafts are there again when the post comes back,
 * and a card never shows up at another post that uses the same element. Where the page has no name,
 * nobody can tell whether it still is the same post, so such a card ends when it folds.
 */
import type { ComposerState, PageAdapter, Target } from "../../domain/page-adapter";
import { insertAfter, isInPage, nextOf } from "../trigger/elements";
import { isDarkAround } from "../trigger/theme";
import { type CardPage, type CardUi, loadedCard } from "./card-page";
import { createFrame, type Frame } from "./frame";

const READING_AFTER_MS = 200;
/** A page that keeps throwing the card away has the last word. The drafts stay. */
const REINSERTIONS_MAX_COUNT = 10;

/** What a card needs from the trigger that opened it. */
export type CardTrigger = Readonly<{
  host: HTMLElement;
  /** The card has closed by itself. */
  fold: () => void;
  focus: () => void;
  /** Drafts wait behind this trigger. */
  setKept: (hasDrafts: boolean) => void;
}>;
type Options = Readonly<{
  adapter: PageAdapter;
  /** Asks the worker for the card's script. False: it did not come. */
  activate: () => Promise<boolean>;
  /** False after an update of the extension: then nothing can be stored any more. */
  isCurrent: () => boolean;
}>;
type Card = {
  target: Target;
  trigger: CardTrigger;
  readonly frame: Frame;
  readonly page: CardPage;
  ui: CardUi | null;
  hasDrafts: boolean;
  isBusy: boolean;
  reinsertions: number;
  /** The words of a post without a name when the card opened. Other words mean another post. */
  words: string | null;
  /** The box that the last answer was about, with its text at that time. */
  seen: ComposerState | undefined;
};
type Key = string | Element;

const keyOf = ({ kind, post, composer, identity }: Target): Key =>
  identity === null ? (composer ?? post) : `${kind} ${identity}`;

class Cards {
  readonly #options: Options;
  /** Folded ones too, as long as they hold something. */
  readonly #cards = new Map<Key, Card>();
  #open: Card | null = null;

  constructor(options: Options) {
    this.#options = options;
  }

  open(target: Target, trigger: CardTrigger): void {
    if (this.#open) this.#closeByItself(this.#open);
    const card = this.#cards.get(keyOf(target)) ?? this.#create(target, trigger);
    Object.assign(card, { target, trigger, reinsertions: 0, words: this.#wordsOf(target) });
    if (!this.#place(card)) return trigger.fold();
    this.#open = card;
    card.frame.focusTitle();
    if (card.ui) card.ui.open();
    else void this.#fill(card);
  }

  #create(target: Target, trigger: CardTrigger): Card {
    const close = () => this.#closeByUser(card);
    const frame = createFrame({ kind: target.kind, onClose: close });
    const { adapter } = this.#options;
    const page: CardPage = {
      kind: target.kind,
      read: () => adapter.readPost(card.target),
      readSelection: () => adapter.readSelection(card.target),
      composerState: () => {
        card.seen = adapter.findComposer(card.target);
        return card.seen.state;
      },
      insert: async (text, mode) => {
        const result = await adapter.insert(card.target, text, mode, card.seen);
        // The card asks now, and its question is about what is in the box at this moment.
        if (!result.ok && result.reason === "has-text") {
          card.seen = adapter.findComposer(card.target);
        }
        return result;
      },
      close,
      focusTitle: frame.focusTitle,
      report: (work) => {
        Object.assign(card, work);
        card.trigger.setKept(work.hasDrafts);
      },
    };
    const card: Card = {
      ...{ target, trigger, frame, page },
      ...{ ui: null, hasDrafts: false, isBusy: false, reinsertions: 0 },
      ...{ words: null, seen: undefined },
    };
    frame.beforeClick(() => {
      // The page has a new answer in the same box, and Luddy has not looked again yet.
      if (!adapter.isAnotherNow(card.target)) return true;
      this.#closeByItself(card);
      return false;
    });
    this.#cards.set(keyOf(target), card);
    return card;
  }

  /** Null: the post has a name, or cannot be read. */
  #wordsOf(target: Target): string | null {
    if (target.identity !== null) return null;
    const source = this.#options.adapter.readPost(target)?.source;
    return source ? JSON.stringify([source.text, source.target?.text]) : null;
  }

  /** Puts the card where it belongs now. False if there is no such place. */
  #place({ target, trigger, frame }: Card): boolean {
    const { adapter } = this.#options;
    const place = adapter.findCardPlace(target);
    if (!place) return false;
    frame.setLook({ isDark: isDarkAround(place), topInset: adapter.topInset() });
    // The trigger is the next stop of the Tab key after the box, and the card follows it.
    const before = nextOf(place) === trigger.host ? trigger.host : place;
    if (nextOf(before) !== frame.host) insertAfter(before, frame.host);
    return true;
  }

  async #fill(card: Card): Promise<void> {
    const { frame } = card;
    frame.empty();
    const timer = setTimeout(frame.sayReading, READING_AFTER_MS);
    const isThere = loadedCard() !== null || (await this.#options.activate());
    clearTimeout(timer);
    // The user may have closed it, and opened it again, in the meantime.
    if (this.#open !== card || card.ui) return;
    const mount = isThere ? loadedCard() : null;
    if (!mount) return frame.sayNotLoaded();
    frame.empty();
    card.ui = mount(frame.body, card.page);
  }

  /** The trigger has folded, or its post is gone. */
  fold(target: Target): void {
    const card = this.#open;
    if (!card || keyOf(card.target) !== keyOf(target) || !this.#options.isCurrent()) return;
    this.#leave(card);
  }

  #leave(card: Card): void {
    card.frame.host.remove();
    if (this.#open === card) this.#open = null;
    card.ui?.flush();
    const isUnnamed = card.target.identity === null;
    if (isUnnamed) card.trigger.setKept(false);
    if (isUnnamed || (!card.hasDrafts && !card.isBusy)) this.#forget(card);
  }

  #forget(card: Card): void {
    card.ui?.unmount();
    card.ui = null;
    for (const [key, one] of this.#cards) if (one === card) this.#cards.delete(key);
  }

  #closeByItself(card: Card): void {
    this.#leave(card);
    card.trigger.fold();
  }

  #closeByUser(card: Card): void {
    this.#closeByItself(card);
    card.trigger.focus();
  }

  /** Luddy has looked at the page again, and this is what the open trigger now stands for. */
  follow(target: Target, trigger: CardTrigger): void {
    const card = this.#open;
    if (!card || card.trigger !== trigger) return;
    card.target = target;
    if (this.#wordsOf(target) !== card.words) return this.#closeByItself(card);
    const { host, root } = card.frame;
    const isThere = isInPage(host);
    // Moving it would take the focus out of the user's hands.
    if (isThere && root.activeElement) return;
    if (!isThere) card.reinsertions += 1;
    const mayStand = card.reinsertions <= REINSERTIONS_MAX_COUNT;
    if (!mayStand || !this.#place(card)) this.#closeByItself(card);
  }

  hasDrafts(target: Target): boolean {
    if (target.identity === null) return false;
    return this.#cards.get(keyOf(target))?.hasDrafts ?? false;
  }

  /** What was typed is stored first. After an update of Luddy that is not possible any more. */
  clear(): void {
    if (this.#open) this.#closeByItself(this.#open);
    for (const card of [...this.#cards.values()]) this.#forget(card);
  }
}

export function createCards(options: Options) {
  const cards = new Cards(options);
  return {
    open: cards.open.bind(cards),
    fold: cards.fold.bind(cards),
    follow: cards.follow.bind(cards),
    hasDrafts: cards.hasDrafts.bind(cards),
    clear: cards.clear.bind(cards),
  };
}
export type CardsOfPage = ReturnType<typeof createCards>;
