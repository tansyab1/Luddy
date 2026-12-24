import type { PostContext } from "@/shared/messaging/contracts";

/**
 * What the rest of Luddy knows about LinkedIn's page. Everything that depends on its markup is behind
 * this interface (ADR-0007). The page is not trusted: it can change at any moment, so each function
 * looks again instead of relying on what an earlier one found, and none of them throws.
 */
export type PageKind = "feed" | "post" | "messaging" | "unknown";

/**
 * Where one trigger belongs: a post with or without its open comment box, or an open reply box.
 *
 * `identity` is what the page called it when it was found, because a page can use an element again
 * for another post. Null: the page has no name for it. Then it can be read, but nothing is inserted.
 */
export type Target =
  | Readonly<{ kind: "post"; post: Element; composer: Element | null; identity: string | null }>
  /** `comment` holds the box. `identity` also says which comment the box answers, or that this is not
   * clear: LinkedIn has one box for a whole thread. */
  | Readonly<{
      kind: "reply";
      post: Element;
      composer: Element;
      comment: Element;
      identity: string | null;
    }>;

/** `uncertain`: a reply, but nobody can tell to which comment. The user must say so (AC-010b). */
export type Reading = Readonly<{
  source: PostContext;
  replyTarget: "none" | "known" | "uncertain";
}>;

export type ComposerState =
  | Readonly<{ state: "empty"; box: HTMLElement }>
  | Readonly<{ state: "has-text"; box: HTMLElement; text: string | null }>
  /** `unclear`: several boxes could be the one, or one could belong to something else. None is used. */
  | Readonly<{ state: "closed" | "unclear" }>;

/** `fill` is for an empty box. It fails with `has-text` rather than touch the user's words. */
export type InsertMode = "fill" | "append" | "replace";
export type InsertResult =
  | Readonly<{ ok: true }>
  | Readonly<{ ok: false; reason: "closed" | "unclear" | "has-text" | "refused" | "changed" }>;

export type Box = Readonly<{ left: number; top: number; right: number; bottom: number }>;

/** The places where a trigger may go, and what already stands there. Measured in the window. */
export type Room = Readonly<{
  /** The trigger becomes the next element after this one, so it is next in the tab order. */
  anchor: Element;
  /** The best place first. */
  rows: readonly Box[];
  taken: readonly Box[];
  isRightToLeft: boolean;
}>;

export type PageAdapter = Readonly<{
  /** Changes with the signals, so that a report about a broken page can name it. */
  version: string;
  /** A change of one of these can open or close a box, or make something a post. */
  structureAttributes: readonly string[];
  /**
   * From the address and the landmark of the page. A page whose posts cannot be recognised still is a
   * `feed` here, with no posts.
   */
  classifyPage: () => PageKind;
  /** Null between two steps without a post, so that the caller can pause. Reads no text. */
  findPosts: () => Generator<Element | null, void>;
  /** The post itself, then its open reply boxes. Empty if it is no post any more. Reads no text. */
  findTargets: (post: Element) => readonly Target[];
  /** Null if there is nothing to go by. `own` is Luddy's element, which takes no space. */
  findRoom: (target: Target, own: Element | null) => Room | null;
  /**
   * The card becomes the next element after this one: below the box, or below what the post shows.
   * Null: the target has no such place.
   */
  findCardPlace: (target: Target) => Element | null;
  /** How far a bar at the top of the window covers the page. Null: not known. */
  topInset: () => number | null;
  /** Only after the user has activated Luddy. Null if the target is gone. */
  readPost: (target: Target) => Reading | null;
  /**
   * Only after the user has chosen "Use selection". Empty if nothing in the public part of this post is
   * selected.
   */
  readSelection: (target: Target) => string;
  /** Only after the user has activated Luddy: it reads whether the box has text. */
  findComposer: (target: Target) => ComposerState;
  /** Only after the user has chosen Insert. It never opens, sends or scrolls anything. */
  /**
   * `asked` is what the user was asked about. If the box or its words are others now, the answer does
   * not count for them, and the result is `has-text`.
   */
  insert: (
    target: Target,
    text: string,
    mode: InsertMode,
    asked?: ComposerState,
  ) => Promise<InsertResult>;
  /** Whether it is certain that this place now belongs to another post, or answers another comment. */
  isAnotherNow: (target: Target) => boolean;
}>;
