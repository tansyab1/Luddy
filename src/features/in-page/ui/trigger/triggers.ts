import { runWhenIdle } from "./idle";
import type { Options as PostOptions } from "./post-triggers";
import { Posts } from "./posts";

const PAUSE_MS = 200;
/** LinkedIn draws its posts some time after the address has changed. */
const UNRECOGNISED_AFTER_MS = 3_000;

type PageReport = "supported" | "unrecognised";

type Options = PostOptions &
  Readonly<{
    /** The worker's answer: consent, mode and page. Null: there is none. */
    mayRun: () => Promise<boolean | null>;
    /** False after an update of the extension has cut this script off. */
    isCurrent?: () => boolean;
    /** Whether this page has posts that Luddy knows. Told once for each change. */
    onPage?: (page: PageReport) => void;
  }>;

/**
 * Keeps one trigger on each post near the screen and at each open reply box (AC-001a). It watches
 * structure, size and visibility only: no scrolling, no keys, no text (NR-106).
 *
 * All work is split into short steps for idle time. An error takes Luddy's triggers away and never
 * reaches the page.
 */
class Triggers {
  readonly #options: Options;
  readonly #posts: Posts;
  readonly #structure: MutationObserver;
  #state: "waiting" | "on" | "off" | "private" | "stopped" = "waiting";
  /** Only the answer to the last question counts. */
  #question = 0;
  #mustScan = true;
  #cancel: (() => void) | null = null;
  #told: PageReport | null = null;
  #doubt: ReturnType<typeof setTimeout> | undefined;

  constructor(options: Options) {
    this.#options = options;
    this.#posts = new Posts(options, () => this.#guard(() => this.#plan()));
    this.#structure = new MutationObserver(() =>
      this.#guard(() => {
        this.#mustScan = true;
        this.#plan();
      }),
    );
  }

  #guard(run: () => void): void {
    if (this.#state === "stopped") return;
    try {
      run();
    } catch {
      this.stop();
    }
  }

  /** Asks the worker, at the start and after each of its signals. */
  refresh(): void {
    this.#question += 1;
    const question = this.#question;
    const answer = (isAllowed: boolean | null) => {
      if (question === this.#question) this.#guard(() => this.#turn(isAllowed));
    };
    this.#options.mayRun().then(answer, () => answer(null));
  }

  /**
   * Beside private messages the worker always says no, and that is not about the settings. So Luddy
   * goes on watching for another page there, and asks again on that one.
   */
  #turn(isAllowed: boolean | null): void {
    const isPrivate = this.#options.adapter.classifyPage() === "messaging";
    this.#state = isAllowed ? "on" : isPrivate ? "private" : "off";
    if (this.#state === "off") {
      this.#pause();
      this.#forgetDoubt();
      this.#structure.disconnect();
      this.#posts.clear();
      // Without an answer nothing may go on, but a fault is no reason to throw drafts away.
      if (isAllowed === false) this.#options.cards.clear();
      return;
    }
    this.#mustScan = true;
    this.#structure.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [...this.#options.adapter.structureAttributes],
    });
    this.#plan();
  }

  /** The pause comes first, so that many changes at once cause one look at the page. */
  #plan(): void {
    if (this.#cancel || (this.#state !== "on" && this.#state !== "private")) return;
    const timer = setTimeout(() => {
      this.#cancel = runWhenIdle(this.#guarded(this.#work()), () => {
        this.#cancel = null;
        if (this.#state === "on" && (this.#mustScan || this.#posts.hasDirty)) this.#plan();
      });
    }, PAUSE_MS);
    this.#cancel = () => clearTimeout(timer);
  }

  #pause(): void {
    this.#cancel?.();
    this.#cancel = null;
  }

  /** A generator throws where it is resumed, so each step is guarded. */
  #guarded(steps: Iterator<unknown>): Iterator<unknown> {
    return {
      next: () => {
        let result: IteratorResult<unknown> = { done: true, value: undefined };
        this.#guard(() => (result = steps.next()));
        return result;
      },
    };
  }

  *#work(): Generator<void, void> {
    const { adapter, isCurrent } = this.#options;
    if (isCurrent && !isCurrent()) return this.stop();
    if (adapter.classifyPage() === "messaging") {
      this.#state = "private";
      this.#forgetDoubt();
      this.#withoutNews(() => this.#posts.clear());
      return;
    }
    // This is another page than the one that the worker has allowed.
    if (this.#state === "private") return this.refresh();
    if (this.#mustScan) {
      this.#mustScan = false;
      yield* this.#posts.scan();
      this.#judge();
    }
    while (this.#withoutNews(() => this.#posts.updateNext())) yield;
  }

  /** A page with posts is known at once. One without gets some time first. */
  #judge(): void {
    if (!this.#posts.isEmpty) {
      this.#forgetDoubt();
      this.#tell("supported");
    } else {
      this.#doubt ??= setTimeout(() => this.#tell("unrecognised"), UNRECOGNISED_AFTER_MS);
    }
  }

  #tell(page: PageReport): void {
    if (page === this.#told) return;
    this.#told = page;
    this.#options.onPage?.(page);
  }

  #forgetDoubt(): void {
    clearTimeout(this.#doubt);
    this.#doubt = undefined;
  }

  /** Luddy's own changes are not news. Those that the page has made before are. */
  #withoutNews<Result>(change: () => Result): Result {
    if (this.#structure.takeRecords().length > 0) this.#mustScan = true;
    const result = change();
    this.#structure.takeRecords();
    return result;
  }

  stop(): void {
    this.#state = "stopped";
    this.#pause();
    this.#forgetDoubt();
    this.#structure.disconnect();
    this.#posts.disconnect();
  }
}

/** Never throws. `refresh` asks the worker again. */
export function startTriggers(options: Options) {
  const triggers = new Triggers(options);
  triggers.refresh();
  return { refresh: () => triggers.refresh(), stop: () => triggers.stop() };
}
