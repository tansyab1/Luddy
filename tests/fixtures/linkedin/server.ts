/**
 * Stands in for www.linkedin.com. Nothing here is copied from LinkedIn. T-055 adds the real set of
 * fixture pages; the spies and the log stay.
 */
import { createServer } from "node:https";
import type { AddressInfo } from "node:net";

const SPY_PATH = "/__spy";

const PAGE = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Made-up feed</title><script src="/__spy.js"></script></head>
  <body>
    <main>
      <h1>Made-up feed</h1>
      <article><p>A made-up post.</p></article>
      <form action="/comment" method="post" aria-label="Comment">
        <textarea aria-label="Comment" name="comment"></textarea>
        <button type="submit">Post</button>
      </form>
    </main>
  </body>
</html>`;

/**
 * Runs in the page. An event that a script made is not trusted, so a click by the test's mouse is
 * not reported. A submit always is: the browser marks it as trusted, whoever asked for it.
 */
const SPY_SCRIPT = `(() => {
  const report = (event) => {
    if (event.isTrusted && event.type !== "submit") return;
    const control = event.target.closest?.("button, a, input, textarea, form, [role], [contenteditable]");
    if (!control) return;
    const name = control.getAttribute("aria-label") || control.textContent.trim();
    navigator.sendBeacon("${SPY_PATH}", event.type + " on " + name);
    if (event.type === "submit") event.preventDefault();
  };
  for (const type of ["click", "submit", "pointerdown", "pointerup", "mousedown", "mouseup", "keydown", "keyup"]) {
    addEventListener(type, report, true);
  }
})();`;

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
    if (url === "/__spy.js") {
      response.setHeader("content-type", "text/javascript").end(SPY_SCRIPT);
      return;
    }
    visits = [...visits, `${method} ${url}`];
    // `form.submit()` fires no event, but it still arrives here.
    if (method === "POST") activations = [...activations, `submit to ${url}`];
    if (url === "/favicon.ico") response.writeHead(204).end();
    else response.setHeader("content-type", "text/html").end(PAGE);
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
