// @vitest-environment jsdom
/**
 * The pages themselves. They are assumptions about LinkedIn (open risk C1), so nothing here proves
 * anything about the real site.
 */
import { globSync, readFileSync } from "node:fs";
import { get } from "node:https";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createCertificate } from "../../e2e/support/certificate";
import { type LinkedInFixture, SPY_SCRIPT, startLinkedInServer } from "./server";
import { MARKER_NAMES, PAGES, type PageName } from "./v1/pages";
import { installTextTraps, takeTextReads } from "./v1/text-traps";

const FOLDER = "tests/fixtures/linkedin";
const NAMES = Object.keys(PAGES) as PageName[];
const CONTROLS =
  "button, a[href], input, textarea, form, [role='button'], [role='textbox'], [contenteditable]";

const show = (name: PageName) => {
  const parsed = new DOMParser().parseFromString(PAGES[name].html, "text/html");
  document.body.replaceWith(document.adoptNode(parsed.body));
};
const count = (selector: string) => document.querySelectorAll(selector).length;

describe("every page", () => {
  it("covers what T-055 lists", () => {
    expect(NAMES).toEqual(
      expect.arrayContaining([
        "feed",
        "single-post",
        "comments",
        "open-boxes",
        "shortened",
        "image",
        "no-text",
        "advertisement",
        "changed-markup",
        "messaging",
        "message-window",
        "dialog",
        "rtl",
        "dark",
        "editors",
        "containers",
        "no-space",
      ]),
    );
  });

  it.each(NAMES)("%s says that its structure is an assumption", (name) => {
    expect(PAGES[name].html).toMatch(/^<!doctype html>\n<!-- [^>]*assumption[^>]*C1/i);
  });

  it.each(NAMES)("%s names no real host, person or brand", (name) => {
    const { html } = PAGES[name];
    expect(html).not.toMatch(/https?:|\/\/[a-z]|@[a-z]+\.|linkedin|microsoft|artdeco/i);
    show(name);
    for (const link of document.querySelectorAll("a[href]")) {
      expect(link.getAttribute("href")).toMatch(/^\/|^#/);
    }
    const people = [...document.querySelectorAll('a[href^="/in/"], a[href^="/company/"]')]
      .map((link) => link.textContent.trim())
      .filter(Boolean);
    for (const person of people) expect(MARKER_NAMES).toContain(person);
  });

  it.each(NAMES)("%s runs under a strict policy: no inline script or style", (name) => {
    show(name);
    expect(count("script:not([src]), style, [style], [onclick]")).toBe(0);
  });
});

it("each source file says at its top that the structure is an assumption", () => {
  for (const path of globSync(`${FOLDER}/v1/*`)) {
    expect(readFileSync(path, "utf8").slice(0, 400), path).toMatch(/assumption[\s\S]*C1/i);
  }
});

describe("the spies", () => {
  const reports: string[] = [];

  beforeAll(() => {
    // `addEventListener` runs once for the whole file: the listeners are on the window.
    navigator.sendBeacon = (_, body) => {
      reports.push(body as string);
      return true;
    };
    window.eval(SPY_SCRIPT);
  });
  beforeEach(() => {
    reports.length = 0;
  });

  it.each(NAMES)("%s: every control reports a click, a key and a pointer event", (name) => {
    show(name);
    const controls = [...document.querySelectorAll(CONTROLS)];
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      reports.length = 0;
      for (const type of ["click", "keydown", "pointerdown"]) {
        control.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
      }
      expect(reports.map((one) => one.split(" on ")[0])).toEqual([
        "click",
        "keydown",
        "pointerdown",
      ]);
    }
  });

  it.each(NAMES)("%s: every form reports a submit", (name) => {
    show(name);
    for (const form of document.querySelectorAll("form")) {
      reports.length = 0;
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      expect(reports).toHaveLength(1);
    }
  });
});

describe("the text traps", () => {
  it("record each way to read text, and let it through", () => {
    installTextTraps();
    document.body.innerHTML = "<p>words</p><textarea></textarea>";
    const p = document.querySelector("p") as HTMLElement;
    const area = document.querySelector("textarea") as HTMLTextAreaElement;
    const text = p.firstChild as Text;
    const range = document.createRange();
    range.selectNodeContents(p);
    takeTextReads();
    const ways: Record<string, () => unknown> = {
      textContent: () => p.textContent,
      innerHTML: () => p.innerHTML,
      outerHTML: () => p.outerHTML,
      nodeValue: () => text.nodeValue,
      data: () => text.data,
      substringData: () => text.substringData(0, 2),
      wholeText: () => text.wholeText,
      value: () => area.value,
      "Range.toString": () => range.toString(),
      "XMLSerializer.serializeToString": () => new XMLSerializer().serializeToString(p),
    };
    for (const [name, read] of Object.entries(ways)) {
      const answer = read();
      expect(takeTextReads(), name).toContain(name);
      if (name !== "value") expect(answer, name).toContain("wo");
    }
  });
});

describe("the server", () => {
  let server: LinkedInFixture;
  const ask = (path: string) =>
    new Promise<{ status: number; policy: string; body: string }>((resolve, reject) => {
      get({ host: "127.0.0.1", port: server.port, path, rejectUnauthorized: false }, (answer) => {
        let body = "";
        answer.on("data", (part) => (body += String(part)));
        answer.on("end", () =>
          resolve({
            status: answer.statusCode ?? 0,
            policy: String(answer.headers["content-security-policy"]),
            body,
          }),
        );
      }).on("error", reject);
    });

  beforeAll(async () => {
    server = await startLinkedInServer(createCertificate());
  });
  afterAll(() => server.stop());

  it("sends a strict policy that allows no inline code, no eval, no other host and no font", async () => {
    const { policy } = await ask("/feed/");
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("font-src 'none'");
    expect(policy).not.toMatch(/unsafe|https?:|\*|data:/);
  });

  it.each(NAMES)("serves %s at an address of its own", async (name) => {
    const { status, body } = await ask(PAGES[name].path);
    expect(status).toBe(200);
    expect(body).toBe(PAGES[name].html);
  });

  it.each(["/messaging/", "/messaging/thread/1/", "/sales/inbox", "/talent/inbox"])(
    "%s is the messaging page",
    async (path) => {
      expect((await ask(path)).body).toBe(PAGES.messaging.html);
    },
  );
});

describe("what the later tasks rely on", () => {
  it("has a container of each width", () => {
    for (const width of [280, 288, 400, 560]) {
      expect(PAGES.containers.html).toContain(`data-width="${width}"`);
    }
  });

  it("has a thread of three levels with an open reply box under the second comment", () => {
    show("comments");
    expect(count("article article article article")).toBeGreaterThan(0);
    expect(count("article article article form")).toBe(1);
  });

  it("has editors that reject text, change it and change it later", () => {
    show("editors");
    for (const kind of ["plain", "paragraphs", "reject", "change", "change-later", "textarea"]) {
      expect(count(`[data-editor="${kind}"]`), kind).toBe(1);
    }
  });

  it("uses the clock and chance nowhere, so that a page is the same each time", () => {
    const random = vi.spyOn(Math, "random");
    show("feed");
    expect(random).not.toHaveBeenCalled();
  });
});
