/** ST5 with a worker that keeps one of each item. */
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import type { StoredData } from "@/shared/messaging/contracts";
import { FULL } from "./voice";

export const AT = "2026-12-23T10:00:00.000Z";
const count = (
  event: StoredData["usage"][number]["event"],
  times: number,
  outcome = "completed",
) => ({
  ...{ date: "2026-12-23", event, providerType: "openai" as const, outcome, count: times },
});
export const ALL: StoredData = {
  secrets: [
    { id: "provider:openai", status: "ok", keyMode: "stored", last4: "4F2A" },
    { id: "provider:anthropic", status: "ok", keyMode: "session", last4: "77BB" },
    { id: "search:tavily", status: "ok", keyMode: "stored", last4: "91C0" },
  ],
  triedSecrets: [],
  settings: {
    mode: "side-panel",
    activeProvider: "openai",
    searchSource: "tavily",
    providers: [
      { provider: "openai", model: "model-a", baseUrl: "https://api.openai.com" },
      { provider: "anthropic", model: "model-b", baseUrl: "https://api.anthropic.com" },
    ],
    triedProviders: [],
  },
  searchNoticeAcceptedFor: "tavily",
  voice: "ok",
  consent: { version: 1, agreedAt: AT },
  installedAt: AT,
  activatedWithin24h: "yes",
  isFlagDeleted: false,
  usage: [
    count("suggestions_shown", 3),
    count("request_failed", 1, "e3"),
    count("request_failed", 2, "cancelled"),
  ],
  damaged: [],
};
export const NOTHING: StoredData = {
  secrets: [],
  triedSecrets: [],
  settings: null,
  searchNoticeAcceptedFor: null,
  voice: "none",
  consent: null,
  installedAt: null,
  activatedWithin24h: "unset",
  isFlagDeleted: false,
  usage: [],
  damaged: [],
};

type Message = Readonly<{ type: string; id?: string; item?: string }>;
const ok = (data: object) => ({ v: 1, ok: true, data });
const FAILED = { v: 1, ok: false, error: { code: "E9", reason: "internal_error" } };
let listeners: readonly ((message: object) => void)[] = [];

export const worker = {
  data: ALL,
  /** The types that fail. */
  failing: [] as readonly string[],
  messages: [] as readonly Message[],
  /** Set it to hold back the answers to everything but `data.list`. */
  wait: null as Promise<void> | null,
};
export const sent = () =>
  worker.messages.filter(({ type }) => type !== "data.list" && type !== "voice.get");

const ITEMS: Readonly<Record<string, Partial<StoredData>>> = {
  settings: { settings: null, searchNoticeAcceptedFor: null },
  consent: { consent: null, searchNoticeAcceptedFor: null },
  usage: { usage: [] },
  activation: { activatedWithin24h: "unset", isFlagDeleted: true },
  "install-time": { installedAt: null },
};
function change({ type, id, item = "" }: Message): Partial<StoredData> {
  if (type === "secret.delete") {
    const others = (secrets: StoredData["secrets"]) => secrets.filter((one) => one.id !== id);
    const { secrets, triedSecrets } = worker.data;
    return { secrets: others(secrets), triedSecrets: others(triedSecrets) };
  }
  if (type === "voice.delete") return { voice: "none" };
  if (type === "consent.withdraw") return ITEMS.consent ?? {};
  if (type === "data.delete-all") return NOTHING;
  return ITEMS[item] ?? {};
}

export const tellChange = () =>
  act(async () => {
    for (const listener of listeners) listener({ v: 1, type: "state.changed" });
    await Promise.resolve();
  });

async function answer(message: Message): Promise<object> {
  worker.messages = [...worker.messages, message];
  const { type } = message;
  if (type === "data.list") return worker.failing.includes(type) ? FAILED : ok(worker.data);
  if (type === "voice.get") {
    return worker.data.consent ? ok({ status: "ok", voice: FULL }) : FAILED;
  }
  await worker.wait;
  if (worker.failing.includes(type)) return FAILED;
  worker.data = { ...worker.data, ...change(message) };
  // As the worker does: the signal comes before the answer.
  for (const listener of listeners) listener({ v: 1, type: "state.changed" });
  return ok({});
}

export function prepareDataPage() {
  listeners = [];
  Object.assign(worker, { data: ALL, failing: [], messages: [], wait: null });
  window.history.replaceState(null, "", "/app.html#/data");
  vi.stubGlobal("chrome", {
    runtime: {
      sendMessage: answer,
      onMessage: {
        addListener: (one: (typeof listeners)[number]) => (listeners = [...listeners, one]),
        removeListener: (one: (typeof listeners)[number]) =>
          (listeners = listeners.filter((other) => other !== one)),
      },
    },
  });
}

export const heading = (name: string) => screen.getByRole("heading", { name });
export const row = (name: string) => {
  const item = heading(name).closest("li");
  if (!item) throw new Error(`${name} is no row`);
  return within(item);
};
export const press = async (name: string) =>
  userEvent.click(await screen.findByRole("button", { name }));
export const dialog = () => within(screen.getByRole("alertdialog"));
