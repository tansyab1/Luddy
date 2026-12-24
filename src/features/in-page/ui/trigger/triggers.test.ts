// @vitest-environment jsdom
/** When triggers come, move and go. The page and its layout are made up; the browser tests are real. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PageAdapter, PageKind, Target } from "../../domain/page-adapter";
import type { CardsOfPage } from "../card/cards";
import { startTriggers } from "./triggers";

type ViewStub = {
  host: HTMLElement;
  kind: string;
  activate: () => void;
  isOpen: boolean;
  isKept: boolean;
};
const made = vi.hoisted(() => ({ views: [] as ViewStub[], fits: true }));
vi.mock("./trigger-view", () => ({
  createTriggerView: ({ kind, onActivate }: { kind: string; onActivate: () => void }) => {
    const view = {
      host: document.createElement("i"),
      kind,
      activate: onActivate,
      isOpen: false,
      isKept: false,
      place: () => made.fits,
      setOpen: (isOpen: boolean) => (view.isOpen = isOpen),
      setKept: (isKept: boolean) => (view.isKept = isKept),
      focus: () => undefined,
    };
    made.views.push(view);
    return view;
  },
}));
vi.mock("./placement", () => ({ findSlot: () => ({}) }));

let kind: PageKind;
let near: (post: Element, isNear?: boolean) => void;
let stop: () => void;
const disconnected: string[] = [];

const cards = {
  open: vi.fn<CardsOfPage["open"]>(),
  fold: vi.fn<CardsOfPage["fold"]>(),
  follow: vi.fn<CardsOfPage["follow"]>(),
  hasDrafts: vi.fn(() => false),
  clear: vi.fn(),
};

/** `<p>` is a post, `<q>` its open box, and `<s>` an open reply box. */
const adapter = {
  version: "test",
  structureAttributes: ["hidden"],
  classifyPage: () => kind,
  *findPosts() {
    if (kind === "messaging") return;
    for (const post of document.querySelectorAll("p")) yield post;
  },
  findTargets: vi.fn((post: Element): readonly Target[] => [
    { kind: "post", post, composer: post.querySelector("q"), identity: post.id || null },
    ...[...post.querySelectorAll("s")].map(
      (composer) => ({ kind: "reply", post, composer, comment: post, identity: "" }) as const,
    ),
  ]),
  findRoom: vi.fn((target: Target) =>
    target.post.hasAttribute("data-full")
      ? null
      : { anchor: target.composer ?? target.post, rows: [], taken: [], isRightToLeft: false },
  ),
  readPost: vi.fn(),
  findComposer: vi.fn(),
  insert: vi.fn(),
  findCardPlace: vi.fn(),
  topInset: vi.fn(),
  readSelection: vi.fn(),
  isAnotherNow: vi.fn(() => false),
} satisfies PageAdapter;

const shown = () => made.views.filter(({ host }) => host.isConnected);
const settle = () => vi.advanceTimersByTimeAsync(1_000);
/** Tells the made-up observer that every post is near the screen. */
const allNear = async () => {
  await settle();
  for (const post of document.querySelectorAll("p")) near(post);
  await settle();
};
const onPage = vi.fn<(page: "supported" | "unrecognised") => void>();
async function start(
  html: string,
  mayRun: () => Promise<boolean | null> = () => Promise.resolve(true),
) {
  document.body.replaceChildren(
    ...new DOMParser().parseFromString(html, "text/html").body.childNodes,
  );
  const triggers = startTriggers({ adapter, mayRun, cards, onPage });
  stop = triggers.stop;
  await allNear();
  return triggers;
}

beforeEach(() => {
  vi.useFakeTimers();
  made.views.length = 0;
  made.fits = true;
  kind = "feed";
  disconnected.length = 0;
  vi.clearAllMocks();
  vi.stubGlobal("requestIdleCallback", (run: (deadline: object) => void) =>
    setTimeout(() => run({ didTimeout: false, timeRemaining: () => 0 }), 1),
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("cancelIdleCallback", (id: number) => clearTimeout(id));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      watched = new Set<Element>();
      constructor(tell: (entries: object[]) => void) {
        near = (target, isIntersecting = true) => {
          if (this.watched.has(target)) tell([{ target, isIntersecting }]);
        };
      }
      observe = (one: Element) => this.watched.add(one);
      unobserve = (one: Element) => this.watched.delete(one);
      disconnect = () => disconnected.push("visibility");
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect = () => disconnected.push("size");
    },
  );
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe("one trigger for each target (AC-001a)", () => {
  it("on the post, at its open box, and one more for a reply box", async () => {
    await start("<p></p><p><q></q></p><p><s></s></p>");
    expect(shown().map(({ kind, host }) => [kind, host.previousElementSibling?.localName])).toEqual(
      expect.arrayContaining([
        ["post", "p"],
        ["post", "q"],
        ["reply", "s"],
      ]),
    );
    expect(shown()).toHaveLength(4);
  });

  it("only for posts near the screen", async () => {
    await start("<p></p>");
    document.body.append(document.createElement("p"));
    await settle();
    expect(shown()).toHaveLength(1);
  });

  it("stays one after very many changes of the page", async () => {
    await start("<p></p><p><q></q></p>");
    for (let round = 0; round < 50; round += 1) {
      const extra = document.createElement("div");
      document.body.append(extra);
      extra.remove();
      await vi.advanceTimersByTimeAsync(20);
    }
    await settle();
    expect(shown()).toHaveLength(2);
    expect(made.views).toHaveLength(2);
  });

  it("moves to the box when that opens, and back when it closes", async () => {
    await start("<p></p>");
    const [post] = document.querySelectorAll("p");
    const box = document.createElement("q");
    post?.append(box);
    await settle();
    expect(shown().map(({ host }) => host.previousElementSibling)).toEqual([box]);
    box.remove();
    await settle();
    expect(shown().map(({ host }) => host.previousElementSibling)).toEqual([post]);
    expect(made.views).toHaveLength(1);
  });

  it("comes back if the page has thrown it away, but not without an end", async () => {
    await start("<p></p>");
    let count = 0;
    for (; count < 40 && shown().length > 0; count += 1) {
      shown()[0]?.host.remove();
      await settle();
    }
    expect(count).toBeGreaterThan(1);
    expect(count).toBeLessThan(20);
  });

  it("goes when its post goes, and no trigger is left behind", async () => {
    await start("<p></p><p></p>");
    document.querySelector("p")?.remove();
    await settle();
    expect(shown()).toHaveLength(1);
  });

  it("needs room: without it there is none, also when it was there before (AC-001c)", async () => {
    await start("<p></p><p data-full></p>");
    expect(shown()).toHaveLength(1);
    made.fits = false;
    document.body.append(document.createElement("div"));
    await settle();
    expect(shown()).toHaveLength(0);
  });

  /** The page is where `topAt` says, by how often its place was asked for. */
  const placedBy = (topAt: (read: number) => number) => {
    let read = 0;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      () => new DOMRect(0, topAt((read += 1)), 100, 20),
    );
  };
  const change = async () => {
    document.body.append(document.createElement("div"));
    await settle();
  };

  it("stays if the page only scrolls while Luddy measures, and is not taken out for it", async () => {
    await start("<p></p>");
    const [trigger] = shown();
    const remove = vi.spyOn(trigger?.host as Element, "remove");
    placedBy((read) => (read <= 2 ? 0 : -400));
    await change();
    expect(shown()).toEqual([trigger]);
    expect(remove).not.toHaveBeenCalled();
  });

  it("comes in although the page scrolls just then", async () => {
    placedBy((read) => (read <= 2 ? 0 : -400));
    await start("<p></p>");
    expect(shown()).toHaveLength(1);
  });

  it("does not stand where it moves the page's own things", async () => {
    placedBy(() => (made.views.some(({ host }) => host.isConnected) ? 30 : 0));
    await start("<p></p>");
    expect(made.views).toHaveLength(1);
    expect(shown()).toHaveLength(0);
  });

  it("does not wake itself up", async () => {
    await start("<p></p>");
    adapter.findTargets.mockClear();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(adapter.findTargets).not.toHaveBeenCalled();
  });
});

describe("only while the worker allows it (AC-002a)", () => {
  it("shows nothing before the answer, and nothing after a refusal", async () => {
    let answer: (isAllowed: boolean) => void = () => undefined;
    await start("<p></p>", () => new Promise((resolve) => (answer = resolve)));
    expect(made.views).toEqual([]);
    answer(false);
    await allNear();
    expect(made.views).toEqual([]);
  });

  it("asks again after the signal, removes everything, and comes back", async () => {
    let isAllowed = true;
    const { refresh } = await start("<p></p>", () => Promise.resolve(isAllowed));
    expect(shown()).toHaveLength(1);
    isAllowed = false;
    refresh();
    await settle();
    expect(shown()).toHaveLength(0);
    document.body.append(document.createElement("p"));
    await allNear();
    expect(shown()).toHaveLength(0);
    isAllowed = true;
    refresh();
    await allNear();
    expect(shown()).toHaveLength(2);
  });

  it("keeps what is there while it asks, and takes the last answer", async () => {
    const answers: ((isAllowed: boolean) => void)[] = [];
    const { refresh } = await start("<p></p>", () => {
      if (answers.length === 0) {
        answers.push(() => undefined);
        return Promise.resolve(true);
      }
      return new Promise((resolve) => answers.push(resolve));
    });
    refresh();
    refresh();
    await settle();
    expect(shown()).toHaveLength(1);
    answers[2]?.(true);
    answers[1]?.(false);
    await settle();
    expect(shown()).toHaveLength(1);
  });

  it("removes everything on a messaging page and asks again after it (AC-024b)", async () => {
    const mayRun = vi.fn(() => Promise.resolve(true));
    await start("<p></p>", mayRun);
    kind = "messaging";
    document.body.append(document.createElement("div"));
    await settle();
    expect(shown()).toHaveLength(0);
    expect(mayRun).toHaveBeenCalledTimes(1);
    kind = "feed";
    document.body.append(document.createElement("div"));
    await allNear();
    expect(shown()).toHaveLength(1);
    expect(mayRun).toHaveBeenCalledTimes(2);
  });

  it("comes when the user goes on from private messages, where the worker says no (AC-024b)", async () => {
    kind = "messaging";
    await start("<p></p>", () => Promise.resolve(kind !== "messaging"));
    expect(shown()).toHaveLength(0);
    kind = "feed";
    document.body.append(document.createElement("div"));
    await allNear();
    expect(shown()).toHaveLength(1);
  });

  it("a change of the settings while messages are shown throws no drafts away", async () => {
    let isAllowed = true;
    const { refresh } = await start("<p></p>", () => Promise.resolve(isAllowed));
    [kind, isAllowed] = ["messaging", false];
    refresh();
    await settle();
    expect(shown()).toHaveLength(0);
    expect(cards.clear).not.toHaveBeenCalled();
    // Nobody can tell there whether Luddy may still run, so the answer comes on the next page.
    kind = "feed";
    document.body.append(document.createElement("div"));
    await settle();
    expect(cards.clear).toHaveBeenCalled();
    expect(shown()).toHaveLength(0);
  });

  it("stop removes every trigger and every observer", async () => {
    const { stop: end } = await start("<p></p>");
    end();
    expect(shown()).toHaveLength(0);
    expect(disconnected).toEqual(expect.arrayContaining(["visibility", "size"]));
    document.body.append(document.createElement("p"));
    await allNear();
    expect(shown()).toHaveLength(0);
  });
});

describe("what the page is (AC-024a)", () => {
  const told = () => onPage.mock.calls.map(([page]) => page);
  const change = async (name = "div") => {
    document.body.append(document.createElement(name));
    await settle();
  };

  it("a page with posts, once", async () => {
    await start("<p></p>");
    await change();
    expect(told()).toEqual(["supported"]);
  });

  it("not recognised only after a while, because posts often come late", async () => {
    await start("");
    expect(told()).toEqual([]);
    await change("p");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(told()).toEqual(["supported"]);
  });

  it("not recognised, also if it was before, and the other way round", async () => {
    await start("<p></p>");
    document.querySelector("p")?.remove();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(told()).toEqual(["supported", "unrecognised"]);
    await change("p");
    expect(told()).toEqual(["supported", "unrecognised", "supported"]);
  });

  it("nothing about private messages, and nothing while Luddy is off", async () => {
    kind = "messaging";
    await start("");
    await vi.advanceTimersByTimeAsync(10_000);
    kind = "feed";
    await start("", () => Promise.resolve(false));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(told()).toEqual([]);
  });

  it("says nothing more once it was turned off or has reached private messages", async () => {
    let isAllowed = true;
    const { refresh } = await start("", () => Promise.resolve(isAllowed));
    isAllowed = false;
    refresh();
    await vi.advanceTimersByTimeAsync(10_000);
    stop();
    await start("");
    kind = "messaging";
    await change();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(told()).toEqual([]);
  });
});

describe("activation", () => {
  const openFirst = async (html = '<p id="one"></p>') => {
    await start(html);
    shown()[0]?.activate();
    return document.querySelector("p") as HTMLElement;
  };

  it("opens and closes, and names the target", async () => {
    await openFirst("<p><q></q></p>");
    const [view] = shown();
    const target = { kind: "post", composer: document.querySelector("q") };
    expect(view?.isOpen).toBe(true);
    expect(cards.open).toHaveBeenLastCalledWith(
      expect.objectContaining(target),
      expect.objectContaining({ host: view?.host }),
    );
    view?.activate();
    expect(view?.isOpen).toBe(false);
    expect(cards.fold).toHaveBeenLastCalledWith(expect.objectContaining(target));
  });

  it("a card that closes by itself folds its trigger", async () => {
    await openFirst();
    cards.open.mock.lastCall?.[1].fold();
    expect(shown()[0]?.isOpen).toBe(false);
    expect(cards.fold).not.toHaveBeenCalled();
  });

  it("folds when its post goes", async () => {
    const post = await openFirst();
    post.remove();
    await settle();
    expect(cards.fold).toHaveBeenCalledWith(expect.objectContaining({ identity: "one" }));
  });

  it("folds when the page uses the element for another post", async () => {
    const post = await openFirst();
    post.id = "another";
    post.append(document.createElement("div"));
    await settle();
    expect(cards.fold).toHaveBeenCalledWith(expect.objectContaining({ identity: "one" }));
    expect(shown()[0]?.isOpen).toBe(false);
    shown()[0]?.activate();
    expect(cards.open).toHaveBeenLastCalledWith(
      expect.objectContaining({ identity: "another" }),
      expect.anything(),
    );
  });

  it("opens for what the page shows now, also before Luddy has looked again", async () => {
    await start("<p id=one></p>");
    document.querySelector("p")?.setAttribute("id", "two");
    made.views[0]?.activate();
    expect(cards.open.mock.calls[0]?.[0].identity).toBe("two");
    await settle();
    expect(made.views[0]?.isOpen).toBe(true);
    expect(cards.fold).not.toHaveBeenCalled();
  });

  it("does not open for a box that has gone a moment before", async () => {
    await start("<p><s></s></p>");
    document.querySelector("s")?.remove();
    made.views.find(({ kind }) => kind === "reply")?.activate();
    expect(cards.open).not.toHaveBeenCalled();
  });

  it("tells the open card what its trigger stands for now", async () => {
    const post = await openFirst();
    const box = document.createElement("q");
    post.append(box);
    await settle();
    expect(cards.follow).toHaveBeenLastCalledWith(
      expect.objectContaining({ composer: box }),
      cards.open.mock.lastCall?.[1],
    );
  });

  it("a trigger that comes back knows that drafts wait for its post", async () => {
    cards.hasDrafts.mockReturnValueOnce(true);
    await start("<p></p>");
    expect(shown()[0]?.isKept).toBe(true);
  });

  it("all cards go when Luddy is turned off", async () => {
    let isAllowed = true;
    const { refresh } = await start("<p></p>", () => Promise.resolve(isAllowed));
    expect(cards.clear).not.toHaveBeenCalled();
    isAllowed = false;
    refresh();
    await settle();
    expect(cards.clear).toHaveBeenCalled();
  });

  it("does nothing if the address has become a private one a moment before", async () => {
    await start("<p></p>");
    kind = "messaging";
    shown()[0]?.activate();
    expect(cards.open).not.toHaveBeenCalled();
  });

  it("reads nothing by itself (NR-106)", async () => {
    await start("<p><q></q><s></s></p>");
    for (const read of [adapter.readPost, adapter.findComposer, adapter.insert]) {
      expect(read).not.toHaveBeenCalled();
    }
  });
});

describe("the page stays as it is", () => {
  it("no listener for keys, scrolling or anything else is on the page", async () => {
    const added = vi.spyOn(EventTarget.prototype, "addEventListener");
    await start("<p></p>");
    const onPage = added.mock.contexts.filter(
      (one) => one === window || one === document || one instanceof Element,
    );
    expect(onPage).toEqual([]);
  });

  it("an error inside Luddy takes the triggers away and does not reach the page", async () => {
    await start("<p></p>");
    adapter.findTargets.mockImplementationOnce(() => {
      throw new Error("made up");
    });
    document.body.append(document.createElement("div"));
    await settle();
    expect(shown()).toHaveLength(0);
  });
});

describe("what the worker's answer does to cards that hold drafts (L2 of the review)", () => {
  it.each([
    ["no: they go", () => Promise.resolve(false), 1],
    ["no answer: they stay", () => Promise.resolve(null), 0],
    ["a fault: they stay", () => Promise.reject(new Error("made up")), 0],
  ])("%s, and the triggers go", async (_, later, times) => {
    const mayRun = vi.fn<() => Promise<boolean | null>>().mockResolvedValueOnce(true);
    const triggers = await start("<p></p>", mayRun);
    expect(shown()).toHaveLength(1);
    mayRun.mockImplementationOnce(later).mockResolvedValue(true);
    triggers.refresh();
    await settle();
    expect(shown()).toHaveLength(0);
    expect(cards.clear).toHaveBeenCalledTimes(times);
    triggers.refresh();
    await allNear();
    expect(shown()).toHaveLength(1);
  });
});
