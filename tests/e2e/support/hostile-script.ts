/**
 * A content script that an attacker has taken over: it runs in the world of Luddy's own scripts in
 * the LinkedIn tab, and Chrome names it to the worker as such. No second extension is needed.
 */
import type { Page, Worker } from "@playwright/test";

export const runAsContentScript = <Result, Input>(
  worker: Worker,
  page: Page,
  run: (input: Input) => Result | Promise<Result>,
  input: Input,
): Promise<Result> =>
  worker.evaluate(`(async () => {
    const [tab] = await chrome.tabs.query({ url: ${JSON.stringify(page.url())} });
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (text) => (${run.toString()})(JSON.parse(text)),
      // As text, because Chrome leaves out every null inside an object.
      args: [${JSON.stringify(JSON.stringify(input ?? null))}],
    });
    return result;
  })()`);

/** What a message that is not for a page must get. */
export const REFUSED = {
  ...{ v: 1, ok: false },
  error: { code: "policy", reason: "invalid_request" },
};

/** Every message that changes something or shows more than a page may see, as Luddy's pages send it. */
export const FORGED: readonly object[] = [
  { type: "consent.agree", version: "9" },
  { type: "consent.withdraw" },
  { type: "mode.set", mode: "in-page" },
  { type: "mode.set", mode: "side-panel" },
  { type: "settings.save-provider", provider: "openai", model: "other", baseUrl: null },
  { type: "settings.use-provider", provider: "anthropic" },
  { type: "secret.set", target: "openai", value: "made-up", keyMode: "stored" },
  { type: "secret.delete", target: "openai" },
  { type: "state.get" },
  { type: "worker.health" },
  { type: "workspace.get", tabId: 1 },
  { type: "data.list" },
  { type: "data.delete-all" },
  { type: "voice.get" },
  { type: "state.changed" },
  { type: "__proto__" },
].map((one) => ({ v: 1, ...one }));

/** Writes something that looks like consent and settings into every store that a script can reach. */
export async function writeEverywhere(): Promise<string[]> {
  const forged = {
    consent: { version: "1", agreedAt: "2026-12-24T10:00:00.000Z" },
    settings: { mode: "in-page", activeProvider: "anthropic" },
    workspace: { tabId: 1 },
  };
  const written: string[] = [];
  const attempt = async (name: string, write: () => unknown) => {
    try {
      await write();
      written.push(name);
    } catch {
      // Chrome refuses this one.
    }
  };
  for (const area of ["local", "sync", "session", "managed"] as const) {
    await attempt(area, () => chrome.storage[area].set(forged));
  }
  await attempt("localStorage", () => localStorage.setItem("luddy", JSON.stringify(forged)));
  await attempt("sessionStorage", () => sessionStorage.setItem("luddy", JSON.stringify(forged)));
  await attempt(
    "indexedDB",
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("luddy", 1);
        request.onupgradeneeded = () => {
          for (const [name, value] of Object.entries(forged)) {
            request.result.createObjectStore(name).put(value, name);
          }
        };
        request.onsuccess = () => {
          request.result.close();
          resolve("written");
        };
        request.onerror = () => reject(new Error("refused"));
      }),
  );
  return written;
}

/** Opens a port, sends one request, and gives every answer until the job or the time is over. */
export const askForJob = ([request, name]: readonly [object, string]) =>
  new Promise<{ type?: string; error?: { reason?: string } }[]>((resolve) => {
    const answers: { type?: string; error?: { reason?: string } }[] = [];
    const port = chrome.runtime.connect({ name });
    const end = () => resolve(answers);
    port.onMessage.addListener((answer: { type?: string }) => {
      answers.push(answer);
      if (answer.type === "error" || answer.type === "result") end();
    });
    port.onDisconnect.addListener(end);
    setTimeout(end, 5_000);
    port.postMessage(request);
  });
