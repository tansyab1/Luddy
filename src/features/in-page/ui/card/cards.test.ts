// @vitest-environment jsdom
/** What becomes of a card as the user and the page act. The look is tested in the browser. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PageAdapter, Reading, Target } from "../../domain/page-adapter";
import type { CardPage, CardUi } from "./card-page";
import { createCards } from "./cards";
import { trusted } from "../../../../../tests/setup/trusted";

vi.mock("../is-real", async () => {
  const { isMarked } = await import("../../../../../tests/setup/trusted");
  return { isReal: isMarked };
});
vi.mock("@/shared/config/build-parts", () => ({ BUILD_MODE: "e2e" }));

let mounted: {
  page: CardPage;
  container: HTMLElement;
  ui: Record<keyof CardUi, ReturnType<typeof vi.fn>>;
}[];
let isCurrent = true;
const activate = vi.fn<() => Promise<boolean>>();
const adapter = {
  findCardPlace: vi.fn((target: Target) => target.composer ?? target.post.firstElementChild),
  topInset: () => null,
  readPost: vi.fn(),
  readSelection: vi.fn(),
  findComposer: vi.fn(),
  insert: vi.fn(),
  isAnotherNow: vi.fn(() => false),
} as unknown as PageAdapter;

const mount = (container: HTMLElement, page: CardPage) => {
  const ui = { open: vi.fn(), flush: vi.fn(), unmount: vi.fn() };
  mounted.push({ page, container, ui });
  return ui;
};
const textOnly = (text: string): Reading => ({
  source: {
    ...{ origin: "page", text, target: null, comments: [] },
    ...{ isShortened: false, hasMedia: false },
  },
  replyTarget: "none",
});
const settle = () => vi.advanceTimersByTimeAsync(0);

function setUp(count = 2) {
  document.body.replaceChildren(
    ...Array.from({ length: count }, () => {
      const post = document.createElement("article");
      post.append(document.createElement("p"), document.createElement("i"));
      return post;
    }),
  );
  const cards = createCards({ adapter, activate, isCurrent: () => isCurrent });
  const targets = [...document.querySelectorAll("article")].map((post, index): Target => ({
    kind: "post",
    post,
    composer: null,
    identity: `post ${index}`,
  }));
  const triggers = targets.map(({ post }) => ({
    host: post.querySelector("i") as HTMLElement,
    fold: vi.fn(),
    focus: vi.fn(),
    setKept: vi.fn(),
  }));
  const act = (name: "open" | "fold" | "follow", index = 0, change: object = {}) => {
    const [target, trigger] = [targets[index], triggers[index]];
    if (!target || !trigger) throw new Error("No such post");
    cards[name]({ ...target, ...change }, trigger);
  };
  return { cards, act, triggers };
}
const hosts = () => [...document.querySelectorAll<HTMLElement>("[data-luddy=card]")];
const inside = (selector: string) => hosts()[0]?.shadowRoot?.querySelector<HTMLElement>(selector);
const escape = (on: Element | null | undefined) =>
  on?.dispatchEvent(
    trusted(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true })),
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  isCurrent = true;
  mounted = [];
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("luddyCard", undefined);
  activate.mockImplementation(() => {
    vi.stubGlobal("luddyCard", mount);
    return Promise.resolve(true);
  });
  return () => vi.useRealTimers();
});

describe("opening", () => {
  it("shows the frame at once, with the focus on its title, before the worker has answered", () => {
    activate.mockReturnValue(new Promise(() => undefined));
    const { act } = setUp();
    act("open");

    expect(hosts()).toHaveLength(1);
    expect(inside("section")?.getAttribute("aria-label")).toBe("Luddy drafts");
    expect(inside("h2")?.textContent).toBe("Comment on this post");
    expect(hosts()[0]?.shadowRoot?.activeElement).toBe(inside("h2"));
    expect(mounted).toEqual([]);
  });

  it("stands behind the place that the adapter names, and behind a trigger that is there", () => {
    const { act } = setUp();
    act("open");
    expect(hosts()[0]?.previousElementSibling?.localName).toBe("i");
  });

  it("names a reply", () => {
    const { act } = setUp();
    act("open", 0, { kind: "reply", composer: document.querySelector("p") });
    expect(inside("h2")?.textContent).toBe("Reply to this comment");
  });

  it("says after 200 ms that Luddy reads, and takes that away for the card", async () => {
    let finish: () => void = () => undefined;
    activate.mockImplementation(async () => {
      await new Promise<void>((resolve) => (finish = resolve));
      vi.stubGlobal("luddyCard", mount);
      return true;
    });
    const { act } = setUp();
    act("open");
    await vi.advanceTimersByTimeAsync(199);
    expect(inside("section")?.textContent).not.toContain("Reading visible text");
    await vi.advanceTimersByTimeAsync(1);
    expect(inside("[role=status]")?.textContent).toBe("Reading visible text");
    finish();
    await settle();
    expect(mounted).toHaveLength(1);
    expect(inside("section")?.textContent).not.toContain("Reading visible text");
  });

  it("loads the card's script once for all cards", async () => {
    const { act } = setUp();
    act("open");
    await settle();
    act("open", 1);
    await settle();
    expect(mounted).toHaveLength(2);
    expect(activate).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["the worker refuses", () => Promise.resolve(false)],
    ["the script did not start", () => Promise.resolve(true)],
  ])("%s: says so, and the next opening tries again", async (_, result) => {
    activate.mockImplementationOnce(result);
    const { act } = setUp();
    act("open");
    await settle();
    expect(inside("[role=alert]")?.textContent).toBe(
      "Luddy could not load this card. Close it and try again.",
    );
    act("fold");
    act("open");
    await settle();
    expect(mounted).toHaveLength(1);
    expect(inside("[role=alert]")).toBeNull();
  });

  it("does not mount into a card that was closed meanwhile", async () => {
    const { act } = setUp();
    act("open");
    act("fold");
    await settle();
    expect(mounted).toEqual([]);
  });
});

describe("folding", () => {
  it("Esc folds it and gives the focus back to the trigger", async () => {
    const { act, triggers } = setUp();
    act("open");
    await settle();
    escape(inside("h2"));
    expect(hosts()).toEqual([]);
    expect(triggers[0]?.fold).toHaveBeenCalledTimes(1);
    expect(triggers[0]?.focus).toHaveBeenCalledTimes(1);
  });

  it("Close does the same", async () => {
    const { act, triggers } = setUp();
    act("open");
    await settle();
    inside("button[aria-label=Close]")?.dispatchEvent(trusted(new MouseEvent("click")));
    expect(hosts()).toEqual([]);
    expect(triggers[0]?.focus).toHaveBeenCalledTimes(1);
  });

  it("with the trigger, the focus stays where it is", () => {
    const { act, triggers } = setUp();
    act("open");
    act("fold");
    expect(hosts()).toEqual([]);
    expect(triggers[0]?.focus).not.toHaveBeenCalled();
  });

  it("stores edits, keeps a card with drafts, and brings the same one back (AC-028d)", async () => {
    const { act, triggers } = setUp();
    act("open");
    await settle();
    mounted[0]?.page.report({ hasDrafts: true, isBusy: false });
    act("fold");
    expect(mounted[0]?.ui.flush).toHaveBeenCalled();
    expect(mounted[0]?.ui.unmount).not.toHaveBeenCalled();
    expect(triggers[0]?.setKept).toHaveBeenLastCalledWith(true);

    act("open");
    await settle();
    expect(mounted).toHaveLength(1);
    expect(mounted[0]?.ui.open).toHaveBeenCalledTimes(1);
    expect(hosts()[0]?.shadowRoot?.contains(mounted[0]?.container ?? null)).toBe(true);
  });

  it("lets a card go that holds nothing", async () => {
    const { act } = setUp();
    act("open");
    await settle();
    act("fold");
    expect(mounted[0]?.ui.unmount).toHaveBeenCalledTimes(1);
  });

  it("opening another card folds the first and keeps its drafts", async () => {
    const { act, triggers } = setUp();
    act("open");
    await settle();
    mounted[0]?.page.report({ hasDrafts: true, isBusy: false });
    act("open", 1);
    await settle();
    expect(hosts()).toHaveLength(1);
    expect(triggers[0]?.fold).toHaveBeenCalledTimes(1);
    expect(mounted[0]?.ui.unmount).not.toHaveBeenCalled();
  });
});

describe("the page changes", () => {
  it("drafts survive when the post goes, and come back with it, also in another element", async () => {
    const { act } = setUp();
    act("open");
    await settle();
    mounted[0]?.page.report({ hasDrafts: true, isBusy: false });
    act("fold");
    act("open", 1, { identity: "post 0" });
    await settle();
    expect(mounted).toHaveLength(1);
    expect(document.querySelectorAll("article")[1]?.contains(hosts()[0] ?? null)).toBe(true);
  });

  it("an element that now shows another post gets another card", async () => {
    const { act } = setUp();
    act("open");
    await settle();
    mounted[0]?.page.report({ hasDrafts: true, isBusy: false });
    act("fold");
    act("open", 0, { identity: "another post" });
    await settle();
    expect(mounted).toHaveLength(2);
    expect(mounted[0]?.ui.unmount).not.toHaveBeenCalled();
  });

  it("a post without a name could be another one now, so its drafts are not shown again (L3)", async () => {
    const { act, cards, triggers } = setUp();
    act("open", 0, { identity: null });
    await settle();
    mounted[0]?.page.report({ hasDrafts: true, isBusy: false });
    act("follow", 0, { identity: null });
    expect(hosts()).toHaveLength(1);
    act("fold", 1, { identity: null });
    expect(hosts()).toHaveLength(1);
    act("fold", 0, { identity: null });
    expect(hosts()).toEqual([]);
    expect(mounted[0]?.ui.flush).toHaveBeenCalled();
    expect(mounted[0]?.ui.unmount).toHaveBeenCalled();
    expect(triggers[0]?.setKept).toHaveBeenLastCalledWith(false);
    const post = document.querySelector("article") as Element;
    expect(cards.hasDrafts({ kind: "post", post, composer: null, identity: null })).toBe(false);
    act("open", 0, { identity: null });
    await settle();
    expect(mounted).toHaveLength(2);
  });

  it("an open card goes when the words of a post without a name change (L3)", async () => {
    const { act } = setUp();
    const reads = (text: string) => vi.mocked(adapter.readPost).mockReturnValue(textOnly(text));
    reads("The first post.");
    act("open", 0, { identity: null });
    await settle();
    act("follow", 0, { identity: null });
    expect(hosts()).toHaveLength(1);
    reads("Another post.");
    act("follow", 0, { identity: null });
    expect(hosts()).toEqual([]);
    reads("The first post.");
    act("open");
    reads("The first post, and the rest of it.");
    act("follow");
    expect(hosts()).toHaveLength(1);
  });

  it("a click does nothing but fold it if its box now answers somebody else (M4)", async () => {
    const { act, triggers } = setUp();
    act("open");
    await settle();
    mounted[0]?.page.report({ hasDrafts: true, isBusy: false });
    const heard = vi.fn();
    mounted[0]?.container.addEventListener("click", heard);
    const click = () => mounted[0]?.container.dispatchEvent(trusted(new MouseEvent("click")));
    click();
    expect(heard).toHaveBeenCalledOnce();
    vi.mocked(adapter.isAnotherNow).mockReturnValueOnce(true);
    click();
    expect(heard).toHaveBeenCalledOnce();
    expect(hosts()).toEqual([]);
    expect(triggers[0]?.fold).toHaveBeenCalled();
    expect(mounted[0]?.ui.unmount).not.toHaveBeenCalled();
  });

  it("asks the adapter about the box that the question was about (L4)", async () => {
    const { act } = setUp();
    act("open");
    await settle();
    const box = document.createElement("div");
    const asked = { state: "has-text", box, text: "Mine" } as const;
    const later = { ...asked, text: "Mine, longer" };
    vi.mocked(adapter.findComposer).mockReturnValueOnce(asked).mockReturnValueOnce(later);
    const again = { ok: false, reason: "has-text" } as const;
    vi.mocked(adapter.insert).mockResolvedValueOnce(again).mockResolvedValueOnce({ ok: true });
    const { page } = mounted[0] as { page: CardPage };
    expect(page.composerState()).toBe("has-text");
    expect(await page.insert("Draft", "replace")).toEqual(again);
    // The question is asked again, and now it is about what is there now.
    await page.insert("Draft", "replace");
    expect(vi.mocked(adapter.insert).mock.calls.map((call) => call.slice(1))).toEqual([
      ["Draft", "replace", asked],
      ["Draft", "replace", later],
    ]);
  });

  it("acts on the post as it was seen last", async () => {
    const { act } = setUp();
    act("open");
    await settle();
    const composer = document.createElement("q");
    document.querySelector("article")?.append(composer);
    act("follow", 0, { composer });
    mounted[0]?.page.read();
    expect(adapter.readPost).toHaveBeenCalledWith(expect.objectContaining({ composer }));
  });

  it("moves to the box that has opened, but not while the user is in it", async () => {
    const { act } = setUp();
    act("open");
    await settle();
    const composer = document.createElement("q");
    document.querySelector("article")?.append(composer);
    act("follow", 0, { composer });
    expect(composer.nextElementSibling).toBeNull();
    (hosts()[0]?.shadowRoot?.activeElement as HTMLElement).blur();
    act("follow", 0, { composer });
    expect(composer.nextElementSibling).toBe(hosts()[0]);
  });

  it("comes back if the page has thrown it away, but not without an end", async () => {
    const { act, triggers } = setUp();
    act("open");
    await settle();
    mounted[0]?.page.report({ hasDrafts: true, isBusy: false });
    let count = 0;
    for (; count < 40 && hosts().length > 0; count += 1) {
      hosts()[0]?.remove();
      act("follow");
    }
    expect(count).toBeGreaterThan(1);
    expect(count).toBeLessThan(20);
    expect(triggers[0]?.fold).toHaveBeenCalled();
    expect(mounted[0]?.ui.flush).toHaveBeenCalled();
    expect(mounted[0]?.ui.unmount).not.toHaveBeenCalled();
  });

  it("clear takes every card away, and stores edits first", async () => {
    const { act, cards } = setUp();
    act("open");
    await settle();
    mounted[0]?.page.report({ hasDrafts: true, isBusy: false });
    cards.clear();
    expect(hosts()).toEqual([]);
    expect(mounted[0]?.ui.unmount).toHaveBeenCalledTimes(1);
  });

  it("after an update of Luddy nothing can be stored, so an open card stays", async () => {
    const { act } = setUp();
    act("open");
    await settle();
    isCurrent = false;
    act("fold");
    expect(hosts()).toHaveLength(1);
  });
});

describe("the page learns nothing", () => {
  it("of keys, clicks, typing and focus inside", async () => {
    const { act } = setUp();
    act("open");
    await settle();
    const heard: string[] = [];
    const types = [
      "keydown",
      "keyup",
      "keypress",
      "click",
      "input",
      "beforeinput",
      "paste",
      "copy",
      "focusin",
      "focusout",
      "pointerdown",
      "mousedown",
    ];
    for (const type of types) document.body.addEventListener(type, () => heard.push(type));
    for (const type of types) {
      inside("h2")?.dispatchEvent(trusted(new Event(type, { bubbles: true, composed: true })));
    }
    expect(heard).toEqual([]);
  });

  it("and what it makes up itself does nothing, also with a part that it has taken out (C1)", async () => {
    const { act } = setUp();
    act("open");
    await settle();
    const heard = vi.fn();
    for (const type of ["click", "keydown", "input"]) {
      mounted[0]?.container.addEventListener(type, heard);
    }
    const button = document.createElement("button");
    mounted[0]?.container.append(button);
    const attack = () => {
      button.click();
      for (const type of ["keydown", "input"]) {
        button.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
      }
    };
    attack();
    inside("button[aria-label=Close]")?.click();
    expect(hosts()).toHaveLength(1);
    document.body.append(mounted[0]?.container ?? "");
    attack();
    expect(heard).not.toHaveBeenCalled();
    button.dispatchEvent(trusted(new MouseEvent("click", { bubbles: true })));
    expect(heard).toHaveBeenCalledOnce();
  });
});
