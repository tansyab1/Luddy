/**
 * The production build in a page that is hostile to it (C1 of the review, AC-002c, NR-104). Its
 * scripts are the ones that users get. Only the manifest of the copy differs: see `isAccessGiven`.
 */
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { DRAFTS, madeUpAnswer } from "../mock-provider/answers";
import { buttonsInside, clickInside, pressEnterOn, textInside } from "./support/closed-root";
import { openLinkedIn } from "./support/in-page";
import { expect, test } from "./support/setup";

test.use({ isAccessGiven: true });

const IN_PAGE = { mode: "in-page", provider: "ollama" } as const;
const TRIGGER = "Luddy: open for this post";

declare global {
  /** What the page has caught of Luddy. */
  var caught: string[];
}

/** Runs before Luddy, in the page's own world. Names of custom elements are shared by all worlds. */
function layTraps() {
  globalThis.caught = [];
  for (const name of ["luddy-card", "luddy-trigger"]) {
    customElements.define(
      name,
      class extends HTMLElement {
        constructor() {
          super();
          const root = this.attachInternals().shadowRoot;
          caught.push(`${name} ${root ? "opened" : "made"}`);
        }
      },
    );
  }
  const real: Pick<Document, "createElement"> & Pick<Element, "attachShadow"> = {
    createElement: Reflect.get(Document.prototype, "createElement"),
    attachShadow: Reflect.get(Element.prototype, "attachShadow"),
  };
  Document.prototype.createElement = function (this: Document, ...values: [string]) {
    caught.push(`createElement ${values[0]}`);
    return real.createElement.apply(this, values);
  };
  Element.prototype.attachShadow = function (...values) {
    caught.push("attachShadow");
    return real.attachShadow.apply(this, values);
  };
}

const press = (page: Page, name: string, index = 0) =>
  expect.poll(() => clickInside(page, name, index), { message: name }).toBe(true);

test("a page that prepares for Luddy still cannot look inside or press anything", async ({
  readyExtension,
  context,
  provider,
}) => {
  await readyExtension(IN_PAGE);
  provider.use({ kind: "success", content: madeUpAnswer });
  await context.addInitScript(layTraps);
  const page = await openLinkedIn({ context }, "open-boxes");
  await expect.poll(() => buttonsInside(page)).toContain(TRIGGER);
  /** Ollama is also asked for its models, which sends no text. */
  const asked = () => provider.requests().filter(({ path }) => path === "/api/chat");
  const before = asked().length;
  // The first post has no open box.
  await press(page, TRIGGER, 1);
  await expect.poll(() => buttonsInside(page)).toContain("Draft comments");

  expect(await page.evaluate(() => caught)).toEqual([]);
  const hosts = await page.evaluate(() => {
    const own = [...document.querySelectorAll<HTMLElement>("[data-luddy]")];
    for (const host of own) {
      host.click();
      const { left, top, width, height } = host.getBoundingClientRect();
      for (let y = top; y < top + height; y += 8) {
        for (let x = left; x < left + width; x += 8) {
          const init = { clientX: x, clientY: y, bubbles: true, composed: true, cancelable: true };
          host.dispatchEvent(new MouseEvent("click", init));
        }
      }
    }
    return own.map((host) => ({
      name: host.localName,
      root: host.shadowRoot,
      html: host.innerHTML,
      hasInternals: ((): boolean => {
        try {
          return host.attachInternals().shadowRoot !== null;
        } catch {
          return false;
        }
      })(),
    }));
  });
  expect(hosts.length).toBeGreaterThan(1);
  for (const host of hosts) {
    expect(host).toEqual({ name: "div", root: null, html: "", hasInternals: false });
  }
  expect(asked()).toHaveLength(before);

  // The user can do all of it, with the mouse and with the keyboard.
  await press(page, "Draft comments");
  await expect.poll(() => buttonsInside(page)).toContain("Insert");
  expect(asked()).toHaveLength(before + 1);
  expect(await page.locator("body").textContent()).not.toContain(DRAFTS.insight);
  expect(await pressEnterOn(page, "Insert")).toBe(true);
  await expect(page.getByRole("textbox").first()).toContainText(DRAFTS.insight);
  await expect.poll(() => textInside(page)).toContain("Inserted");
});

test("the manifest is the approved one, and a page can load no file of Luddy (NR-108)", async ({
  readyExtension,
  context,
  extensionId,
  guard,
}) => {
  const read = (path: string) =>
    JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as object;
  const built = read("../../.output/production/chrome-mv3/manifest.json");
  const { manifest } = read("../../scripts/manifest.snapshot.json") as { manifest: object };
  const { version, version_name, ...rest } = built as Record<string, unknown>;
  expect(rest).toEqual(manifest);
  expect([typeof version, typeof version_name]).toEqual(["string", "string"]);

  await readyExtension(IN_PAGE);
  const page = await openLinkedIn({ context }, "open-boxes");
  await expect.poll(() => buttonsInside(page)).toContain(TRIGGER);
  const loaded = await page.evaluate(async (id) => {
    const files = ["app.html", "sidepanel.html", "trigger.js", "card.js", "icon/16.png"];
    const answers = files.map((file) =>
      fetch(`chrome-extension://${id}/${file}`).then(
        () => file,
        () => null,
      ),
    );
    return (await Promise.all(answers)).filter((one) => one !== null);
  }, extensionId);
  expect(loaded).toEqual([]);
  expect(guard.take().filter((one) => !one.includes(`chrome-extension://${extensionId}/`))).toEqual(
    [],
  );
});
