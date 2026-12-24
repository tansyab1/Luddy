/** Where a marker could have ended up: messages, consoles, stores, and the files of Chrome's profile. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { BrowserContext, Page, Worker } from "@playwright/test";

type Texts = Readonly<Record<string, string>>;

declare global {
  /** What this page of Luddy got from the worker, as JSON. */
  var luddyReceived: string[];
}

/** Runs before the scripts of a page of Luddy, and notes each answer and event that it gets. */
function noteMessages() {
  if (location.protocol !== "chrome-extension:") return;
  globalThis.luddyReceived = [];
  const note = (one: unknown) => void luddyReceived.push(JSON.stringify(one) ?? "nothing");
  const runtime = chrome.runtime as unknown as {
    sendMessage: (...values: unknown[]) => Promise<unknown>;
    connect: (...values: unknown[]) => chrome.runtime.Port;
  };
  const send = runtime.sendMessage.bind(chrome.runtime);
  const connect = runtime.connect.bind(chrome.runtime);
  runtime.sendMessage = async (...values) => {
    const answer = await send(...values);
    const { type } = values[0] as { type?: string };
    // The form of ST3 shows the voice, so this one answer to the app page has to hold it.
    note(type === "voice.get" ? type : answer);
    return answer;
  };
  runtime.connect = (...values) => {
    const port = connect(...values);
    port.onMessage.addListener(note);
    return port;
  };
  chrome.runtime.onMessage.addListener(note);
}

/** Starts to listen. Pages that are open already are not heard. */
export async function listen(context: BrowserContext, worker: Worker) {
  const lines: string[] = [];
  const messages: string[] = [];
  const hear = (one: Worker) => one.on("console", (line) => void lines.push(line.text()));
  hear(worker);
  context.on("serviceworker", hear);
  context.on("console", (line) => void lines.push(line.text()));
  await context.addInitScript(noteMessages);
  return {
    console: () => lines.join("\n"),
    messages: () => messages.join("\n"),
    /** Before a page is left: what it heard goes with it. */
    keepMessages: async (page: Page) => {
      messages.push(...(await page.evaluate(() => globalThis.luddyReceived)));
    },
  };
}

/** All that Luddy keeps, as text. An encrypted value is written as its bytes. */
export const storesOf = (page: Page): Promise<Texts> =>
  page.evaluate(async () => {
    const settled = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(new Error("cannot read"));
      });
    const readable = (_: string, value: unknown) =>
      value instanceof ArrayBuffer || ArrayBuffer.isView(value)
        ? new TextDecoder("latin1").decode(value)
        : value;
    const database = await settled(indexedDB.open("luddy"));
    const names = [...database.objectStoreNames];
    const records = await Promise.all(
      names.map((name) => settled(database.transaction(name).objectStore(name).getAll())),
    );
    database.close();
    const session = await chrome.storage.session.get(null);
    return {
      indexedDB: JSON.stringify(records, readable),
      session: JSON.stringify(session),
      diagnostics: JSON.stringify(session["diagnostics"] ?? null),
      local: JSON.stringify(await chrome.storage.local.get(null)),
      sync: JSON.stringify(await chrome.storage.sync.get(null)),
      localStorage: JSON.stringify({ ...localStorage, ...sessionStorage }),
    };
  });

/** The files of a closed profile that hold a text, in one of the two ways in which Chrome writes it. */
export function filesWith(folder: string, text: string): readonly string[] {
  const forms = [Buffer.from(text, "utf8"), Buffer.from(text, "utf16le")];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => {
      const bytes = readFileSync(path);
      return forms.some((form) => bytes.includes(form));
    });
}
