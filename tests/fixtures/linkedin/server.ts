/**
 * Stands in for www.linkedin.com. Nothing here is copied from LinkedIn: the pages in `v1` are an
 * assumption about its structure (open risk C1).
 */
import { readFileSync } from "node:fs";
import { createServer } from "node:https";
import type { AddressInfo } from "node:net";
import { join } from "node:path";

import { pageAt } from "./v1/pages";
import { STYLE } from "./v1/style";

const SPY_PATH = "/__spy";

/** As strict as the page of experiment L2 (architecture §13): Luddy must not need anything more. */
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  "font-src 'none'",
  "form-action 'self'",
  "base-uri 'none'",
  // One test puts a page into a frame of another one, to prove that Luddy refuses the frame.
  "frame-src 'self'",
  "frame-ancestors 'self'",
].join("; ");

const PICTURE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#bbb"/></svg>`;

/**
 * Runs in the page. An event that a script made is not trusted, so a click by the test's mouse is
 * not reported. A submit always is: the browser marks it as trusted, whoever asked for it.
 */
export const SPY_SCRIPT = `(() => {
  const report = (event) => {
    if (event.isTrusted && event.type !== "submit") return;
    const control = event.target.closest?.("button, a, input, textarea, select, form, summary, [role], [contenteditable]");
    if (!control) return;
    const name = control.getAttribute("aria-label") || control.textContent.trim();
    navigator.sendBeacon("${SPY_PATH}", event.type + " on " + name);
    if (event.type === "submit") event.preventDefault();
  };
  for (const type of ["click", "dblclick", "auxclick", "submit", "pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "keydown", "keypress", "keyup"]) {
    addEventListener(type, report, true);
  }
})();`;

/** What the pages load. Only pages themselves count as visits. */
const FILES: Readonly<Record<string, readonly [type: string, content: string]>> = {
  "/__spy.js": ["text/javascript", SPY_SCRIPT],
  "/__page.js": [
    "text/javascript",
    readFileSync(join(import.meta.dirname, "v1/page-script.js"), "utf8"),
  ],
  "/__page.css": ["text/css", STYLE],
  "/__picture.svg": ["image/svg+xml", PICTURE],
};

export async function startLinkedInServer(tls: Readonly<{ key: string; cert: string }>) {
  let visits: readonly string[] = [];
  let activations: readonly string[] = [];
  const server = createServer(tls, (request, response) => {
    const { method, url = "/" } = request;
    response.setHeader("x-luddy-fixture", "linkedin");
    if (url === SPY_PATH) {
      let text = "";
      request.on("data", (part) => (text += String(part)));
      request.on("end", () => {
        activations = [...activations, text];
        response.writeHead(204).end();
      });
      return;
    }
    const file = FILES[url];
    if (file) {
      response.setHeader("content-type", file[0]).end(file[1]);
      return;
    }
    visits = [...visits, `${method} ${url}`];
    // `form.submit()` fires no event, but it still arrives here.
    if (method === "POST") activations = [...activations, `submit to ${url}`];
    if (url === "/favicon.ico") response.writeHead(204).end();
    else {
      response.setHeader("content-security-policy", POLICY);
      response.setHeader("content-type", "text/html").end(pageAt(url));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as AddressInfo).port,
    visits: () => visits,
    /** What a script did to LinkedIn's controls. It must stay empty. */
    activations: () => activations,
    clearActivations: () => {
      activations = [];
    },
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

export type LinkedInFixture = Awaited<ReturnType<typeof startLinkedInServer>>;
