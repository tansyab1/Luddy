/** Storage, vault and gate in a real browser: what a unit test with stand-ins cannot show. */
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { expect, test } from "./support/fixtures";
import { LINKEDIN_ORIGIN } from "./support/hosts";
import { openPage } from "./support/open-page";
import { loadWorkerCode, stopWorker, type WorkerCode } from "./support/worker-code";

declare const luddyTestCode: WorkerCode;

const KEY = "made-up-words-for-a-test-wxyz";
const PRIVATE_TEXT = "made-up private text";
const refusal = (reason: string) => ({ v: 1, ok: false, error: { code: "policy", reason } });
/** The answer to `page.view-state` when every check has said yes and no provider is set up. */
const passed = {
  ...{ v: 1, ok: true },
  data: { destination: null, textBudget: null, pendingIntentId: null },
};

const openApp = async (context: BrowserContext, extensionId: string) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/app.html`);
  return page;
};
const openFeed = async (context: BrowserContext) => {
  const page = await context.newPage();
  await openPage(page, `${LINKEDIN_ORIGIN}/feed/`);
  return page;
};
const send = (page: Page, message: object): Promise<unknown> =>
  page.evaluate((one) => chrome.runtime.sendMessage<object, unknown>(one), message);

/** Sends from a content script in the LinkedIn tab, which is a real sender of the kind "page". */
const sendFromContentScript = (app: Page, message: object, allFrames = false): Promise<unknown[]> =>
  app.evaluate(
    async ([one, everywhere]) => {
      const [tab] = await chrome.tabs.query({ url: "https://www.linkedin.com/*" });
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab?.id ?? -1, allFrames: everywhere },
        func: (content: object) => chrome.runtime.sendMessage<object, unknown>(content),
        args: [one],
      });
      return results.map(({ result }) => result);
    },
    [message, allFrames] as const,
  );

const agree = (worker: Worker) =>
  worker.evaluate(async () => {
    const { createBroadcast, createStateRepository, DISCLOSURE_VERSION } = luddyTestCode;
    const onWrite = createBroadcast({ api: chrome, hasInPage: true });
    const state = createStateRepository({ onWrite });
    await state.saveConsent({ version: DISCLOSURE_VERSION, agreedAt: "2026-12-23T10:00:00.000Z" });
    await state.updateSettings({ mode: "in-page", activeProvider: "openai" });
  });

// The production build has no access to LinkedIn before the user grants it, so these need `e2e`.
test("the worker says that it is healthy", async ({ context, extensionId }) => {
  const app = await openApp(context, extensionId);

  expect(await send(app, { v: 1, type: "worker.health" })).toMatchObject({
    ok: true,
    data: { storage: "ok" },
  });
});

test("consent, mode, settings and a key survive a restart of the worker", async ({
  context,
  worker,
  extensionId,
}) => {
  const app = await openApp(context, extensionId);
  await openFeed(context);
  const viewState = { v: 1, type: "page.view-state" };
  expect(await sendFromContentScript(app, viewState)).toEqual([refusal("consent_missing")]);
  await loadWorkerCode(worker);
  await agree(worker);
  await worker.evaluate(async (value) => {
    const session = chrome.storage.session;
    const vault = luddyTestCode.createVault({ session, onWrite: () => Promise.resolve() });
    const origin = "https://api.openai.com";
    await vault.putSecret("provider:openai", { value, origin, keyMode: "stored" });
    await vault.putSecret("search:tavily", { value, origin, keyMode: "session" });
  }, KEY);

  await stopWorker(context, app);
  // This message wakes the worker, so its listener must be there from the first moment.
  expect(await sendFromContentScript(app, viewState)).toEqual([passed]);
  expect(await worker.evaluate(() => "luddyTestCode" in globalThis)).toBe(false);
  await loadWorkerCode(worker);

  const found = await worker.evaluate(async () => {
    const { createStateRepository, createVault } = luddyTestCode;
    const onWrite = () => Promise.resolve();
    const vault = createVault({ session: chrome.storage.session, onWrite });
    const read = (id: "provider:openai" | "search:tavily") =>
      vault.withSecret(id, "https://api.openai.com", (secret) => Promise.resolve(secret));
    return {
      settings: await createStateRepository({ onWrite }).readSettings(),
      keys: [await read("provider:openai"), await read("search:tavily")],
    };
  });
  expect(found).toMatchObject({
    settings: { status: "ok", value: { mode: "in-page", activeProvider: "openai" } },
    keys: [KEY, KEY],
  });
});

test("the vault's key cannot be taken out of the browser's store", async ({ worker }) => {
  await loadWorkerCode(worker);

  const result = await worker.evaluate(async (value) => {
    const session = chrome.storage.session;
    const vault = luddyTestCode.createVault({ session, onWrite: () => Promise.resolve() });
    const origin = "https://api.openai.com";
    await vault.putSecret("provider:openai", { value, origin, keyMode: "stored" });
    const settled = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(new Error("cannot read"));
      });
    const database = await settled(indexedDB.open("luddy"));
    const store = database.transaction("vault").objectStore("vault");
    const { key } = (await settled(store.get("vault-key"))) as { key: CryptoKey };
    database.close();
    return crypto.subtle.exportKey("raw", key).then(
      () => "exported",
      (error: unknown) => (error as DOMException).name,
    );
  }, KEY);

  expect(result).toBe("InvalidAccessError");
});

test("a content script cannot reach the extension's stores", async ({
  context,
  worker,
  extensionId,
}) => {
  const app = await openApp(context, extensionId);
  await openFeed(context);
  await loadWorkerCode(worker);
  await agree(worker);

  const seen = await app.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: "https://www.linkedin.com/*" });
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab?.id ?? -1 },
      func: async () => {
        // This opens a database of linkedin.com, whatever its name is.
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open("luddy");
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(new Error("cannot open"));
        });
        const stores = [...database.objectStoreNames];
        database.close();
        indexedDB.deleteDatabase("luddy");
        const session = await Promise.resolve()
          .then(() => chrome.storage.session.get(null))
          .then(
            () => "readable",
            () => "refused",
          );
        return { origin: location.origin, stores, session };
      },
    });
    return result?.result;
  });

  expect(seen).toEqual({ origin: LINKEDIN_ORIGIN, stores: [], session: "refused" });
  const settings = await worker.evaluate(() =>
    luddyTestCode.createStateRepository({ onWrite: () => Promise.resolve() }).readSettings(),
  );
  expect(settings).toMatchObject({ status: "ok", value: { mode: "in-page" } });
});

test("the app page and the real side panel are told apart by what Chrome says about them", async ({
  context,
  extensionId,
}) => {
  const app = await openApp(context, extensionId);
  const onlyForPanel = { v: 1, type: "workspace.get", tabId: 1 };
  await app.evaluate(async () => {
    const { id } = await chrome.windows.getCurrent();
    await chrome.sidePanel.open({ windowId: id ?? -1 });
  });
  const sendFromPanel = () =>
    app.evaluate(async (one) => {
      type View = Window & { chrome: typeof chrome };
      const views = chrome.extension.getViews() as View[];
      const panel = views.find(({ location }) => location.pathname === "/sidepanel.html");
      return panel?.chrome.runtime.sendMessage<object, unknown>(one);
    }, onlyForPanel);

  // The sender is accepted, and the next check, for consent, refuses.
  await expect.poll(sendFromPanel).toEqual(refusal("consent_missing"));
  expect(await send(app, onlyForPanel)).toEqual(refusal("invalid_request"));
});

test("a private page and a frame are refused with the address that Chrome gives", async ({
  context,
  worker,
  extensionId,
}) => {
  const app = await openApp(context, extensionId);
  const feed = await openFeed(context);
  await loadWorkerCode(worker);
  await agree(worker);
  const message = { v: 1, type: "page.view-state" };
  await feed.evaluate(async () => {
    const frame = document.createElement("iframe");
    frame.src = "/feed/frame";
    document.body.append(frame);
    await new Promise((resolve) => frame.addEventListener("load", resolve));
  });

  const answers = await sendFromContentScript(app, message, true);
  expect(answers).toHaveLength(2);
  expect(answers).toEqual(expect.arrayContaining([passed, refusal("invalid_request")]));

  // LinkedIn changes the address without loading a page.
  await feed.evaluate(() => history.pushState(null, "", "/messaging/thread/1/"));
  expect(await sendFromContentScript(app, message)).toEqual([refusal("messaging_page")]);
  await feed.evaluate(() => history.pushState(null, "", "/feed/"));
  expect(await sendFromContentScript(app, message)).toEqual([passed]);
});

test("the change signal reaches pages and content scripts with nothing in it", async ({
  context,
  worker,
  extensionId,
}) => {
  // Writing the install time gives a signal of its own. It must be over before this counts.
  await loadWorkerCode(worker);
  const installRecord = () =>
    worker.evaluate(async () => {
      const { createStateRepository } = luddyTestCode;
      return (await createStateRepository({ onWrite: () => Promise.resolve() }).readActivation())
        .status;
    });
  await expect.poll(installRecord).toBe("ok");
  const app = await openApp(context, extensionId);
  const feed = await openFeed(context);
  await app.evaluate(async () => {
    const received: unknown[] = [];
    Object.assign(globalThis, { received });
    chrome.runtime.onMessage.addListener((message, sender) => {
      // The setup tab that opened after the install sends its questions here too.
      if (!sender.tab) received.push(message);
    });
    const [tab] = await chrome.tabs.query({ url: "https://www.linkedin.com/*" });
    await chrome.scripting.executeScript({
      target: { tabId: tab?.id ?? -1 },
      func: () => {
        chrome.runtime.onMessage.addListener((message) => {
          document.documentElement.dataset.received = JSON.stringify(message);
        });
      },
    });
  });
  await agree(worker);

  const signal = { v: 1, type: "state.changed" };
  const received = () =>
    app.evaluate(() => (globalThis as unknown as { received: unknown[] }).received);
  // Two writes: consent and settings.
  await expect.poll(received).toEqual([signal, signal]);
  await expect(feed.locator("html")).toHaveAttribute("data-received", JSON.stringify(signal));
});

test("without consent a click opens the panel, and the text is stored nowhere", async ({
  context,
  worker,
  extensionId,
}) => {
  const app = await openApp(context, extensionId);
  const feed = await openFeed(context);
  await app.evaluate(async (text) => {
    const [tab] = await chrome.tabs.query({ url: "https://www.linkedin.com/*" });
    await chrome.scripting.executeScript({
      target: { tabId: tab?.id ?? -1 },
      args: [text],
      func: (post: string) => {
        document.querySelector("article")?.addEventListener("click", () => {
          const source = {
            origin: "page",
            text: post,
            target: null,
            comments: [],
            isShortened: false,
            hasMedia: false,
          };
          void chrome.runtime
            .sendMessage({ v: 1, type: "page.open-panel", tab: "research", source })
            .then((answer: unknown) => {
              document.documentElement.dataset.answer = JSON.stringify(answer);
            });
        });
      },
    });
  }, PRIVATE_TEXT);
  await feed.bringToFront();

  await feed.getByText("A made-up post.").click();

  await expect(feed.locator("html")).toHaveAttribute(
    "data-answer",
    JSON.stringify(refusal("consent_missing")),
  );
  const openPanels = () =>
    worker.evaluate(
      async () => (await chrome.runtime.getContexts({ contextTypes: ["SIDE_PANEL"] })).length,
    );
  await expect.poll(openPanels).toBe(1);
  expect(await worker.evaluate(() => chrome.storage.session.get(null))).toEqual({});
  await loadWorkerCode(worker);
  const consent = await worker.evaluate(() =>
    luddyTestCode.createStateRepository({ onWrite: () => Promise.resolve() }).readConsent(),
  );
  expect(consent).toEqual({ status: "missing" });
});

test("the guarded fetch reaches its destination only, without cookies, and follows no redirect", async ({
  context,
  worker,
  provider,
}) => {
  const names = (index: number) => Object.keys(provider.requests()[index]?.headers ?? {});
  await context.addCookies([
    {
      name: "made-up",
      value: "cookie",
      domain: "api.openai.com",
      path: "/",
      secure: true,
      sameSite: "None",
    },
  ]);
  // An ordinary request does carry the cookie, so a missing one below means something.
  await worker.evaluate(async () => {
    await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      body: "{}",
      credentials: "include",
    });
  });
  expect(names(0)).toContain("cookie");
  await loadWorkerCode(worker);
  const ask = (path = "/v1/responses", host = "api.openai.com") =>
    worker.evaluate(async (url) => {
      const request = {
        url,
        origin: "https://api.openai.com",
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
        signal: new AbortController().signal,
      } as const;
      return luddyTestCode
        .createGuardedFetch()(request)
        .then(
          ({ status }) => status,
          (error: unknown) => String(error),
        );
    }, `https://${host}${path}`);

  expect(await ask()).toBe(200);
  expect(names(1)).toContain("content-type");
  expect(names(1)).not.toContain("cookie");
  expect(names(1)).not.toContain("referer");
  expect(await ask("/v1/responses", "api.anthropic.com")).toContain("origin_mismatch");
  expect(provider.requests()).toHaveLength(2);
  provider.use({ kind: "redirect" });
  expect(await ask()).toContain("connection_failed");
  expect(provider.requests()).toHaveLength(3);
});

test("a job port answers, and nothing is sent without consent or a destination", async ({
  context,
  worker,
  extensionId,
  provider,
}) => {
  const app = await openApp(context, extensionId);
  const runTest = () =>
    app.evaluate(
      () =>
        new Promise<unknown>((resolve) => {
          const port = chrome.runtime.connect({ name: "job" });
          port.onMessage.addListener(resolve);
          port.onDisconnect.addListener(() => resolve("closed"));
          port.postMessage({
            v: 1,
            requestId: "request-1",
            destinationId: "never-shown",
            kind: "test",
            target: "openai",
          });
        }),
    );
  const refusedJob = (reason: string) => ({
    v: 1,
    requestId: "request-1",
    type: "error",
    error: { code: "policy", reason },
  });

  expect(await runTest()).toEqual(refusedJob("consent_missing"));
  await loadWorkerCode(worker);
  await agree(worker);
  expect(await runTest()).toEqual(refusedJob("destination_changed"));
  expect(provider.requests()).toEqual([]);
});
