/** The voice pages with a worker that keeps one voice. */
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import type { VoiceProfile } from "@/shared/messaging/contracts";

export const EMPTY: VoiceProfile = {
  tone: null,
  expertise: "",
  language: null,
  avoidPhrases: [],
  samples: [],
};
export const FULL: VoiceProfile = {
  tone: "warm",
  expertise: "Supply chains.",
  language: "fr",
  avoidPhrases: ["synergy", "game changer"],
  samples: ["The first sample.", "The second sample."],
};

type Message = Readonly<{ type: string; voice?: VoiceProfile }>;
const ok = (data: object) => ({ v: 1, ok: true, data });
const FAILED = { v: 1, ok: false, error: { code: "E9", reason: "internal_error" } };

let listeners: readonly ((message: object) => void)[] = [];
export const worker = {
  status: "none" as "ok" | "none" | "damaged",
  voice: null as VoiceProfile | null,
  /** The types that fail. */
  failing: [] as readonly string[],
  /** What `state.get` answers. */
  state: {} as object,
  messages: [] as readonly Message[],
  /** Set it to hold back every answer. */
  wait: null as Promise<void> | null,
};

export const has = (voice: VoiceProfile | null) =>
  Object.assign(worker, { voice, status: voice ? "ok" : "none" });
export const sent = (type: string) => worker.messages.filter((message) => message.type === type);
export const tellChange = () =>
  act(async () => {
    for (const listener of listeners) listener({ v: 1, type: "state.changed" });
    await Promise.resolve();
  });

function answer({ type, voice }: Message): object {
  if (worker.failing.includes(type)) return FAILED;
  if (type === "voice.save") has(voice ?? null);
  if (type === "voice.delete") has(null);
  if (type === "voice.get") return ok({ status: worker.status, voice: worker.voice });
  return ok(type === "state.get" ? worker.state : {});
}

export function prepareVoice() {
  listeners = [];
  Object.assign(worker, { status: "none", voice: null, failing: [], messages: [], wait: null });
  // jsdom has no layout, which Radix asks for when a list opens.
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = () => false;
  vi.stubGlobal("chrome", {
    runtime: {
      sendMessage: async (message: Message) => {
        worker.messages = [...worker.messages, message];
        await worker.wait;
        return answer(message);
      },
      onMessage: {
        addListener: (one: (typeof listeners)[number]) => (listeners = [...listeners, one]),
        removeListener: (one: (typeof listeners)[number]) =>
          (listeners = listeners.filter((other) => other !== one)),
      },
    },
    tabs: { query: () => Promise.resolve([]) },
  });
}

export const button = (name: string) => screen.getByRole("button", { name });
export const field = (name: string) => screen.getByRole<HTMLTextAreaElement>("textbox", { name });
export const press = (name: string) => userEvent.click(button(name));
export const fill = async (name: string, text: string) => {
  await userEvent.clear(field(name));
  await userEvent.click(field(name));
  await userEvent.paste(text);
};
export const choose = async (name: string, option: string) => {
  await userEvent.click(screen.getByRole("combobox", { name }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
};
