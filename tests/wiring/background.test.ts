/** The worker as `background.ts` wires it, with a job that waits. Only the job itself is made up. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import background from "@/entrypoints/background";
import type { JobEvent } from "@/shared/messaging/contracts";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { FeatureJobs } from "@/shared/messaging/jobs";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import { storedDestination } from "@/features/providers/application/stored-destination";
import { createFakePort } from "../setup/fake-port";
import { useEmptyDatabase } from "../setup/indexed-db";
import { createFakeSessionArea } from "../setup/session-area";

const readModelFact = () => Promise.resolve("unknown" as const);

const worker = vi.hoisted(() => ({
  services: null as WorkerServices | null,
  /** Gets the signal of the request that waits. */
  sent: null as AbortSignal | null,
}));

vi.mock("@/features/providers/worker", async (importActual) => ({
  ...(await importActual<object>()),
  providersJobs: ((services) => {
    worker.services = services;
    return {
      test: (_call, { send }) =>
        send((signal) => {
          worker.sent = signal;
          return new Promise(() => {});
        }),
    };
  }) satisfies FeatureJobs,
}));

const ORIGIN = "https://api.openai.com";
const listeners = {
  connect: vi.fn<(listener: (port: chrome.runtime.Port) => void) => void>(),
  message: vi.fn(),
  installed: vi.fn<(listener: (details: { reason: string }) => void) => void>(),
  menu: vi.fn(),
};
const create = vi.fn();
const removeAll = vi.fn((done: () => void) => done());
const setPanelBehavior = vi.fn(() => Promise.resolve());
const sendMessage = vi.fn(() => Promise.resolve());

const sender = {
  id: "luddy",
  origin: "chrome-extension://luddy",
  url: "chrome-extension://luddy/app.html",
  frameId: 0,
  tab: { id: 1, url: "chrome-extension://luddy/app.html" },
} as chrome.runtime.MessageSender;

const services = () => {
  if (!worker.services) throw new Error("the worker did not start");
  return worker.services;
};

async function startJob() {
  const { state, vault } = services();
  await state.saveConsent({ version: DISCLOSURE_VERSION, agreedAt: "2026-12-24T10:00:00.000Z" });
  await state.saveProvider({
    type: "openai",
    model: "model-a",
    baseUrl: ORIGIN,
    jsonMode: "schema",
    lastTestedAt: null,
  });
  await vault.putSecret("provider:openai", {
    value: "made-up-words-for-a-test-wxyz",
    origin: ORIGIN,
    keyMode: "stored",
  });
  const line = await storedDestination({ state, readModelFact }, "openai");
  const { worker: port, screen } = createFakePort(sender);
  const received: JobEvent[] = [];
  screen.onMessage.addListener((event: JobEvent) => void received.push(event));
  listeners.connect.mock.lastCall?.[0](port);
  screen.postMessage({
    v: 1,
    requestId: "request-1",
    destinationId: line.isReady ? line.destinationId : "none",
    kind: "test",
    target: "openai",
  });
  await vi.waitFor(() => expect(worker.sent).not.toBeNull());
  expect(received).toEqual([]);
  return received;
}

beforeEach(() => {
  useEmptyDatabase();
  Object.assign(worker, { services: null, sent: null });
  vi.stubGlobal("chrome", {
    runtime: {
      id: "luddy",
      sendMessage,
      onConnect: { addListener: listeners.connect },
      onMessage: { addListener: listeners.message },
      onInstalled: { addListener: listeners.installed },
    },
    storage: { session: createFakeSessionArea().area },
    tabs: { query: () => Promise.resolve([]), sendMessage },
    contextMenus: { onClicked: { addListener: listeners.menu }, create, removeAll },
    sidePanel: { open: vi.fn(), setPanelBehavior },
  });
  void background.main();
});

it("registers every listener before it waits for anything", () => {
  expect(listeners.connect).toHaveBeenCalledOnce();
  expect(listeners.message).toHaveBeenCalledOnce();
  expect(listeners.installed).toHaveBeenCalledOnce();
  expect(listeners.menu).toHaveBeenCalledOnce();
});

it("the toolbar button and the shortcut open the side panel", () => {
  expect(setPanelBehavior).toHaveBeenLastCalledWith({ openPanelOnActionClick: true });
});

describe("Chrome's install event", () => {
  const createTab = vi.fn(() => Promise.resolve({}));
  const happen = (reason: string) => {
    createTab.mockClear();
    vi.stubGlobal("chrome", {
      ...chrome,
      runtime: { ...chrome.runtime, getURL: (path: string) => `chrome-extension://luddy${path}` },
      tabs: { ...chrome.tabs, create: createTab },
    });
    listeners.installed.mock.lastCall?.[0]({ reason });
  };

  it("stores the time and opens the disclosure on a new installation", async () => {
    happen("install");

    await vi.waitFor(async () =>
      expect(await services().state.readActivation()).toMatchObject({ status: "ok" }),
    );
    expect(createTab).toHaveBeenCalledOnce();
  });

  it.each(["update", "chrome_update", "shared_module_update"])(
    "does neither on %s",
    async (reason) => {
      happen(reason);
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(await services().state.readActivation()).toEqual({ status: "missing" });
      expect(createTab).not.toHaveBeenCalled();
    },
  );
});

it.each(["install", "update", "chrome_update"])("the menu item is made on %s", (reason) => {
  create.mockClear();
  vi.stubGlobal("chrome", {
    ...chrome,
    runtime: { ...chrome.runtime, getURL: (path: string) => path },
    tabs: { ...chrome.tabs, create: () => Promise.resolve({}) },
  });
  listeners.installed.mock.lastCall?.[0]({ reason });
  expect(create).toHaveBeenCalledOnce();
});

describe("a running job", () => {
  it.each([
    ["consent is withdrawn", () => services().state.deleteConsent(), "consent_missing"],
    [
      "the key is deleted",
      () => services().vault.deleteSecret("provider:openai"),
      "destination_changed",
    ],
    [
      "the provider is removed",
      () => services().state.deleteProvider("openai"),
      "destination_changed",
    ],
  ])("stops when %s", async (_name, change, reason) => {
    const received = await startJob();
    await change();

    await vi.waitFor(() => expect(worker.sent?.aborted).toBe(true));
    await vi.waitFor(() =>
      expect(received).toEqual([
        expect.objectContaining({ type: "error", error: { code: "policy", reason } }),
      ]),
    );
  });

  it("goes on after a write that does not matter to it", async () => {
    await startJob();
    await services().state.updateSettings({ activeProvider: "openai" });

    expect(worker.sent?.aborted).toBe(false);
  });

  it("no write waits for a program that is asked again", async () => {
    await startJob();
    const { state } = services();
    const never = new Promise<never>(() => {});
    // The check of the running job reads the consent first, as it can ask Ollama later.
    vi.spyOn(state, "consentStatus").mockReturnValue(never);
    const written = state.updateSettings({ activeProvider: "openai" }).then(() => "written");

    expect(await Promise.race([written, new Promise((done) => setTimeout(done, 200))])).toBe(
      "written",
    );
  });

  it("tells the screens about every write", async () => {
    sendMessage.mockClear();
    await services().vault.deleteSecret("provider:openai");

    expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ v: 1, type: "state.changed" });
  });
});
