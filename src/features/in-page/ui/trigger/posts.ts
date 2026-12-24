import { createPostTriggers, type Options } from "./post-triggers";

/** So that a trigger is there before its post comes into view. */
const NEAR = "600px 0px";

/** The posts of the page, which are near the screen, and which need another look. */
export class Posts {
  readonly #options: Options;
  readonly #onDirty: () => void;
  readonly #posts = new Map<Element, ReturnType<typeof createPostTriggers>>();
  readonly #near = new Set<Element>();
  readonly #dirty = new Set<Element>();
  readonly #visibility: IntersectionObserver;
  readonly #size: ResizeObserver;

  constructor(options: Options, onDirty: () => void) {
    this.#options = options;
    this.#onDirty = onDirty;
    this.#visibility = new IntersectionObserver((entries) => this.#onVisibility(entries), {
      rootMargin: NEAR,
    });
    this.#size = new ResizeObserver((entries) => {
      for (const { target } of entries) if (this.#near.has(target)) this.#mark(target);
    });
  }

  get isEmpty(): boolean {
    return this.#posts.size === 0;
  }

  get hasDirty(): boolean {
    return this.#dirty.size > 0;
  }

  #mark(post: Element): void {
    this.#dirty.add(post);
    this.#onDirty();
  }

  #onVisibility(entries: readonly IntersectionObserverEntry[]): void {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) this.#near.delete(target);
      else if (this.#posts.has(target)) {
        this.#near.add(target);
        this.#mark(target);
      }
    }
  }

  /** Finds new posts and forgets the ones that are gone, in steps. */
  *scan(): Generator<void, void> {
    const seen = new Set<Element>();
    for (const post of this.#options.adapter.findPosts()) {
      if (post) {
        seen.add(post);
        this.#watch(post);
      }
      yield;
    }
    for (const post of [...this.#posts.keys()]) if (!seen.has(post)) this.#forget(post);
    for (const post of this.#near) this.#dirty.add(post);
  }

  #watch(post: Element): void {
    if (this.#posts.has(post)) return;
    this.#posts.set(post, createPostTriggers(this.#options, post));
    this.#visibility.observe(post);
    this.#size.observe(post);
  }

  #forget(post: Element): void {
    this.#posts.get(post)?.remove();
    for (const known of [this.#posts, this.#near, this.#dirty]) known.delete(post);
    this.#visibility.unobserve(post);
    this.#size.unobserve(post);
  }

  /** Updates one post. False if there is none left. */
  updateNext(): boolean {
    const [post] = this.#dirty;
    if (!post) return false;
    this.#dirty.delete(post);
    this.#posts.get(post)?.update();
    return true;
  }

  clear(): void {
    for (const post of [...this.#posts.keys()]) this.#forget(post);
  }

  disconnect(): void {
    this.clear();
    this.#visibility.disconnect();
    this.#size.disconnect();
  }
}
