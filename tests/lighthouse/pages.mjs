/** The built pages over HTTP on this computer, with a stand-in for the parts of Chrome that they use. */
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";

/** @typedef {Record<string, unknown>} Answers What the worker said to each type of message. */

const TYPES = /** @type {Record<string, string>} */ ({
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".svg": "image/svg+xml",
});
const STAND_IN = "/lighthouse-stand-in.js";

/**
 * @param {import("@playwright/test").Page} page
 * @param {string} url
 */
export async function textOf(page, url) {
  await page.goto(url);
  await page.getByRole("heading").first().waitFor();
  await page.waitForLoadState("networkidle");
  return page.locator("body").innerText();
}

/**
 * Sets up the real extension as a user does up to the choice of a provider, opens its pages, and
 * writes down what they ask the worker and get.
 * @param {import("@playwright/test").BrowserContext} context
 * @param {string[]} urls
 * @returns {Promise<{ answers: Answers, texts: string[] }>} `texts` is what each page shows.
 */
export async function recordAnswers(context, urls) {
  const page = await context.newPage();
  await page.goto(urls[0] ?? "");
  await page.getByRole("button", { name: "I am 18 or older and I agree" }).click();
  await page.getByRole("radio", { name: "Side panel only" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.addInitScript(() => {
    const kept = /** @type {Answers} */ ({});
    const send = /** @type {(message: { type: string }) => Promise<unknown>} */ (
      chrome.runtime.sendMessage.bind(chrome.runtime)
    );
    Object.assign(chrome.runtime, {
      sendMessage: async (/** @type {{ type: string }} */ message) => {
        const answer = await send(message);
        kept[message.type] = answer;
        return answer;
      },
    });
    Object.assign(globalThis, { luddyAnswers: kept });
  });
  /** @type {Answers} */
  let answers = {};
  /** @type {string[]} */
  let texts = [];
  for (const url of urls) {
    await page.goto("about:blank");
    texts = [...texts, await textOf(page, url)];
    const more = /** @type {unknown} */ (await page.evaluate("globalThis.luddyAnswers"));
    answers = { ...answers, .../** @type {Answers} */ (more) };
  }
  await page.close();
  return { answers, texts };
}

/** Runs in the page before Luddy's code. A message without a recorded answer is a visible error. */
const standIn = (/** @type {Answers} */ answers) => {
  const event = { addListener: () => undefined, removeListener: () => undefined };
  const port = { onMessage: event, onDisconnect: event, postMessage: () => undefined };
  Object.assign(chrome, {
    runtime: {
      id: "luddy",
      getURL: (/** @type {string} */ path) => new URL(path, location.origin).href,
      connect: () => ({ ...port, disconnect: () => undefined }),
      ...{ onMessage: event, onConnect: event },
      sendMessage: (/** @type {{ type: string }} */ { type }) =>
        type in answers
          ? Promise.resolve(answers[type])
          : Promise.reject(new Error(`No recorded answer to ${type}`)),
    },
    permissions: { contains: () => Promise.resolve(false), request: () => Promise.resolve(false) },
    storage: { session: { get: () => Promise.resolve({}), set: () => Promise.resolve() } },
    tabs: {
      ...{ onActivated: event, onUpdated: event },
      query: () => Promise.resolve([{ id: 1, active: true }]),
    },
  });
};

/**
 * @param {string} folder The built extension.
 * @param {Answers} answers
 */
export async function startPageServer(folder, answers) {
  const parsed = /** @type {unknown} */ (
    JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8"))
  );
  const { content_security_policy: policy } =
    /** @type {{ content_security_policy: { extension_pages: string } }} */ (parsed);
  const script = `globalThis.chrome ??= {}; (${standIn.toString()})(${JSON.stringify(answers)});`;
  const contentOf = (/** @type {string} */ path) => {
    if (path === STAND_IN) return Buffer.from(script);
    const content = readFileSync(join(folder, normalize(path)));
    if (extname(path) !== ".html") return content;
    return Buffer.from(
      content.toString().replace("<script", `<script src="${STAND_IN}"></script>\n    <script`),
    );
  };
  const server = createServer(({ url = "/" }, response) => {
    const { pathname } = new URL(url, "http://127.0.0.1");
    try {
      const content = gzipSync(contentOf(pathname));
      response.writeHead(200, {
        "content-type": TYPES[extname(pathname)] ?? "application/octet-stream",
        "content-encoding": "gzip",
        // The same policy as in the extension.
        "content-security-policy": policy.extension_pages,
      });
      response.end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(undefined)));
  const address = server.address();
  const port = address && typeof address === "object" ? address.port : 0;
  return {
    origin: `http://127.0.0.1:${port}`,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}
