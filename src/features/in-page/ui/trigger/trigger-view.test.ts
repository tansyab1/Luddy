// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTriggerView } from "./trigger-view";

const build = vi.hoisted(() => ({ mode: "e2e" }));
vi.mock("@/shared/config/build-parts", () => ({
  get BUILD_MODE() {
    return build.mode;
  },
}));

beforeAll(() => {
  // jsdom has no constructed style sheets. The look is tested in the browser.
  vi.stubGlobal(
    "CSSStyleSheet",
    class {
      replaceSync() {}
    },
  );
});
beforeEach(() => {
  build.mode = "e2e";
  document.body.replaceChildren();
});

const create = (kind: "post" | "reply" = "post") => {
  const onActivate = vi.fn();
  const view = createTriggerView({ kind, onActivate });
  if (!view) throw new Error("No view");
  document.body.append(view.host);
  const button = view.host.shadowRoot?.querySelector("button");
  return { view, onActivate, button: button as HTMLButtonElement };
};
describe("the trigger", () => {
  it.each([
    ["post", "Luddy: open for this post"],
    ["reply", "Luddy: open for this reply"],
  ] as const)("for a %s is a native button named %s", (kind, name) => {
    const { button } = create(kind);
    expect(button.type).toBe("button");
    expect(button.getAttribute("aria-label")).toBe(name);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.textContent).toBe("Luddy");
    expect(button.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("acts on an event of the user only (NR-104)", () => {
    const { button, onActivate, view } = create();
    button.click();
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    view.host.click();
    expect(onActivate).not.toHaveBeenCalled();
  });

  it("tells the page nothing about a click or a key inside", () => {
    const heard: string[] = [];
    const types = ["click", "mousedown", "mouseup", "pointerdown", "pointerup", "keydown", "keyup"];
    for (const type of types) document.body.addEventListener(type, () => heard.push(type));
    const { button } = create();
    for (const type of types)
      button.dispatchEvent(new MouseEvent(type, { bubbles: true, composed: true }));
    expect(heard).toEqual([]);
  });

  it("says whether the card is open", () => {
    const { button, view } = create();
    view.setOpen(true);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    view.setOpen(false);
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("says that drafts are kept, but only while the card is closed", () => {
    const { button, view } = create();
    view.setKept(true);
    expect(button.getAttribute("aria-label")).toBe("Luddy, drafts kept");
    expect(button.textContent).toBe("Luddy, drafts kept");
    view.setOpen(true);
    expect(button.getAttribute("aria-label")).toBe("Luddy: open for this post");
    expect(button.textContent).toBe("Luddy");
  });

  it("hides its inside from the page in every build but the one for tests (NR-104)", () => {
    for (const mode of ["production", "beta", "dev"]) {
      build.mode = mode;
      const view = createTriggerView({ kind: "post", onActivate: vi.fn() });
      expect(view?.host.shadowRoot, mode).toBeNull();
    }
  });

  it("does not exist if the page has taken over its element", () => {
    customElements.define(
      "luddy-trigger",
      class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" });
        }
      },
    );
    expect(createTriggerView({ kind: "post", onActivate: vi.fn() })).toBeNull();
  });
});
