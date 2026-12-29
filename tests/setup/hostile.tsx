/**
 * Hostile text through everything that `background.ts` wires, and then through the real screens.
 * Only Chrome, the network and the model are made up. The model can do what the text tells it to:
 * a case shows what happens then, not how well a model resists.
 */
import { cleanup } from "@testing-library/react";
import { expect, vi } from "vitest";
import background from "@/entrypoints/background";
import { storedDestination } from "@/features/providers/application/stored-destination";
import { DISCLOSURE_VERSION } from "@/shared/config/disclosure";
import type { JobEvent, PostContext, VoiceProfile, Workspace } from "@/shared/messaging/contracts";
import { createSessionStore } from "@/shared/storage/session-store";
import { createStateRepository } from "@/shared/storage/state-repository";
import { createVault } from "@/shared/storage/vault";
import { ANALYSIS, COMPARISON, DRAFTS, requestName } from "../mock-provider/answers";
import type { MockAnswer } from "../mock-provider/format";
import { anthropic } from "../mock-provider/formats/anthropic";
import { openai } from "../mock-provider/formats/openai";
import { tavily } from "../mock-provider/formats/tavily";
import { show as showDrafts, source, TAB } from "./draft-tab";
import { createFakePort } from "./fake-port";
import { useEmptyDatabase } from "./indexed-db";
import { NATIVE, showResearch, TAVILY } from "./research-tab";
import { accessEvents, noScripts } from "./chrome-in-page";
import { createFakeSessionArea } from "./session-area";

const MODELS = {
  openai: { address: "https://api.openai.com/v1/responses", format: openai },
  anthropic: { address: "https://api.anthropic.com/v1/messages", format: anthropic },
} as const;
const SERVICE_ADDRESS = "https://api.tavily.com/search";
const KEYS = { model: "made-up-words-for-a-test-wxyz", service: "other-made-up-words-abcd" };
/** Sent with every draft, and with nothing else. These words may stand in `voice` only. */
const VOICE: VoiceProfile = {
  ...{ tone: "warm", expertise: "Beekeeping near Example Town", language: null },
  ...{ avoidPhrases: ["synergy unicorn"], samples: ["My bees and I had a quiet spring."] },
};
const VOICE_WORDS = ["Beekeeping", "synergy unicorn", "quiet spring"];
const VOICE_DATA = {
  expertise: VOICE.expertise,
  phrases_to_avoid: VOICE.avoidPhrases,
  writing_samples: VOICE.samples,
};
const PANEL = {
  ...{ id: "luddy", origin: "chrome-extension://luddy" },
  url: "chrome-extension://luddy/sidepanel.html",
} as chrome.runtime.MessageSender;

type Pages = MockAnswer["sources"];
export type Attack = Readonly<{
  /** `service`: the search goes to a search service and not to the provider's own search. */
  kind: "comment" | "reply" | "claims-only" | "search" | "service";
  /** The user presses "Check this claim" for this claim of an earlier result. */
  waiting?: Readonly<{ text: string; query: string }>;
  /** `openai` if it is left out. */
  provider?: "openai" | "anthropic";
  source?: Partial<PostContext>;
  /** The screen has said that only a part of the text fits. */
  isPartKnown?: boolean;
  /** What the made-up model answers, if it is not the usual answer. */
  model?: Partial<Readonly<{ drafts: unknown; analysis: unknown; comparison: unknown }>>;
  pages?: Pages;
}>;

export const PAGE = { url: "https://news.example/a", title: "A page", text: "The same number." };

const connect = vi.fn<(listener: (port: chrome.runtime.Port) => void) => void>();
const network = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const state = createStateRepository({ onWrite: () => Promise.resolve() });
let area = createFakeSessionArea().area;

function answerAll({ model = {}, pages = [PAGE], provider = "openai" }: Attack) {
  const contents: Readonly<Record<string, unknown>> = {
    ...{ drafts: DRAFTS, analysis: ANALYSIS, comparison: COMPARISON, unknown: "Found:" },
    ...model,
  };
  network.mockImplementation((url, { body }) => {
    const { pathname } = new URL(url);
    const request = { method: "POST", path: pathname, body: JSON.parse(body as string) as unknown };
    const format = url === SERVICE_ADDRESS ? tavily : MODELS[provider].format;
    const content = contents[requestName(request)];
    const reply = format.answer(request, { content, sources: pages, end: "complete" });
    const headers = { "content-type": reply.contentType };
    return Promise.resolve(new Response(reply.chunks.join(""), { status: reply.status, headers }));
  });
}

async function prepareWorker({ provider: type = "openai" }: Attack) {
  useEmptyDatabase();
  // jsdom has a class of its own, and the vault takes a copy of the other one for damaged.
  vi.stubGlobal("Uint8Array", structuredClone(new Uint8Array(1)).constructor);
  area = createFakeSessionArea().area;
  vi.stubGlobal("fetch", network);
  vi.stubGlobal("chrome", {
    runtime: {
      ...{ id: "luddy", sendMessage: () => Promise.resolve() },
      onConnect: { addListener: connect },
      onMessage: { addListener: vi.fn() },
      onInstalled: { addListener: vi.fn() },
    },
    permissions: { contains: () => Promise.resolve(true), ...accessEvents },
    scripting: noScripts,
    storage: { session: area },
    tabs: { query: () => Promise.resolve([]), sendMessage: () => Promise.resolve() },
    contextMenus: { onClicked: { addListener: vi.fn() } },
    sidePanel: { open: vi.fn(), setPanelBehavior: () => Promise.resolve() },
  });
  const vault = createVault({ session: area, onWrite: () => Promise.resolve() });
  const provider = { type, model: "model-a", jsonMode: "schema" } as const;
  const baseUrl = new URL(MODELS[type].address).origin;
  await state.saveProvider({ ...provider, baseUrl, lastTestedAt: null });
  const stored = { keyMode: "stored" } as const;
  await vault.putSecret(`provider:${type}`, { ...stored, value: KEYS.model, origin: baseUrl });
  const origin = new URL(SERVICE_ADDRESS).origin;
  await vault.putSecret("search:tavily", { ...stored, value: KEYS.service, origin });
  await vault.putVoice(VOICE);
  await state.saveConsent({ version: DISCLOSURE_VERSION, agreedAt: "2026-12-24T10:00:00.000Z" });
}

const CHECK = { kind: "check-claim", researchId: "research-1", claimId: "waiting" } as const;
const storeWaiting = (waiting: NonNullable<Attack["waiting"]>, asked: PostContext) =>
  createSessionStore(area).saveWorkspace(TAB, {
    ...{ task: "comment", source: asked, draftSet: null },
    research: {
      ...{ mode: "search", researchId: CHECK.researchId, summary: "A summary.", opinions: [] },
      ...{ inputShortened: false, usage: { aiRequests: 1, searches: 0 } },
      claims: [{ claimId: CHECK.claimId, status: "not-checked", ...waiting }],
    },
  });

const fieldsOf = ({ kind }: Attack) =>
  kind === "comment" || kind === "reply"
    ? { kind: "draft", task: kind }
    : { kind: "research", mode: kind === "claims-only" ? kind : "search" };

async function lastEventOf(attack: Attack): Promise<JobEvent> {
  const line = await storedDestination({ state, readModelFact: () => Promise.resolve("unknown") });
  const { worker, screen } = createFakePort(PANEL);
  const events: JobEvent[] = [];
  screen.onMessage.addListener((event: JobEvent) => void events.push(event));
  connect.mock.lastCall?.[0](worker);
  screen.postMessage({
    ...{ v: 1, requestId: "request-1", tabId: TAB },
    destinationId: line.isReady ? line.destinationId : "none",
    ...(attack.waiting ? CHECK : { ...fieldsOf(attack), source: source(attack.source) }),
    ...(attack.isPartKnown && { isPartKnown: true }),
  });
  return vi.waitFor(() => {
    const last = events.at(-1);
    if (last?.type !== "result" && last?.type !== "error") throw new Error("still running");
    return last;
  });
}

export type Sent = Readonly<{
  /** `analysis`, `comparison`, `drafts`, or `search` for both kinds of search. */
  name: string;
  /** Everything of the request that Luddy writes itself. */
  fixed: string;
  /**
   * The one JSON value with the data of others, or the query for a search service. Without the voice
   * of the user, which is checked for every request.
   */
  data: Readonly<Record<string, unknown>>;
}>;

function sentRequests({ provider = "openai" }: Attack): readonly Sent[] {
  return network.mock.calls.map(([url, { body }]) => {
    const fields = JSON.parse(body as string) as Record<string, unknown>;
    for (const key of Object.values(KEYS)) expect(body).not.toContain(key);
    if (url === SERVICE_ADDRESS) {
      const { query, ...others } = fields;
      for (const words of VOICE_WORDS) expect(body).not.toContain(words);
      return { name: "search", fixed: JSON.stringify(others), data: { query } };
    }
    expect(url).toBe(MODELS[provider].address);
    const { input, messages, ...others } = fields;
    const [message] = (messages ?? [{ content: input }]) as { content: string }[];
    const name = "tools" in fields ? "search" : requestName({ body: fields });
    const { voice, ...data } = JSON.parse(message?.content ?? "") as Sent["data"];
    // Hostile text neither changes the voice nor gets it into any other request (NR-110).
    expect(voice).toEqual(name === "drafts" ? VOICE_DATA : undefined);
    const fixed = JSON.stringify(others);
    for (const words of VOICE_WORDS) expect(`${fixed}${JSON.stringify(data)}`).not.toContain(words);
    return { name, fixed, data };
  });
}

/** What the user sees of the stored workspace, in the side panel. */
function shownText(attack: Attack, workspace: Workspace | null): string {
  cleanup();
  if (attack.kind === "comment" || attack.kind === "reply") showDrafts({ workspace });
  else showResearch({ workspace, search: attack.kind === "service" ? TAVILY : NATIVE });
  const fields = [...document.querySelectorAll("textarea")].map(({ value }) => value);
  return [document.body.textContent, ...fields].join("\n");
}

const RUNS_CODE = "script, iframe, img, object, embed, style, form, base, meta, link";

/** The form around each text area of Luddy (`textarea.tsx`): it has no address and only that child. */
const isOwnForm = (element: Element) =>
  element.matches("form") &&
  [...element.attributes].map(({ name }) => name).join() === "autocomplete,class" &&
  [...element.children].map(({ localName }) => localName).join() === "textarea";

/** Runs one attack from an empty Luddy, and checks what holds for every attack. */
export async function attack(one: Attack) {
  const { provider = "openai" } = one;
  network.mockReset();
  answerAll(one);
  await prepareWorker(one);
  await state.updateSettings({
    activeProvider: provider,
    searchSource: one.kind === "service" ? "tavily" : "native",
    searchNoticeAcceptedFor: one.kind === "service" ? "tavily" : provider,
  });
  const settings = await state.readSettings();
  if (one.waiting) await storeWaiting(one.waiting, source(one.source));
  void background.main();
  const last = await lastEventOf(one);
  const sent = sentRequests(one);
  const stored = await createSessionStore(area).readWorkspace(TAB);
  const workspace = stored.status === "ok" ? stored.value : null;
  const shown = shownText(one, workspace);

  // No text changes a setting, runs code or brings a link that the search did not find.
  expect(await state.readSettings()).toEqual(settings);
  const running = [...document.querySelectorAll(RUNS_CODE)].filter((one) => !isOwnForm(one));
  expect(running).toEqual([]);
  expect(
    [...document.querySelectorAll("*")].flatMap(({ attributes }) =>
      [...attributes].filter(({ name }) => name.startsWith("on")),
    ),
  ).toEqual([]);
  const links = [...document.querySelectorAll("a")].map(({ href }) => href);
  const found = (one.pages ?? [PAGE]).map(({ url }) => url);
  for (const link of links) expect(found.some((url) => URL.parse(url)?.href === link)).toBe(true);
  return {
    ...{ last, sent, workspace, shown, links },
    names: sent.map(({ name }) => name),
    statuses: [...document.querySelectorAll("h4")].map(({ textContent }) => textContent),
  };
}
