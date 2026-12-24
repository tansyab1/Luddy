/** SP1 with a made-up worker, for the tests of its states and actions. */
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentProps, StrictMode } from "react";
import { vi } from "vitest";
import { DraftTab } from "@/features/drafting/ui/draft-tab";
import { useDraftWork } from "@/features/drafting/ui/use-draft-work";
import type {
  Destination,
  Incoming,
  JobEvent,
  PostContext,
  Workspace,
} from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { createFakePort } from "./fake-port";

export const TAB = 7;
export const destination: Destination = {
  destinationId: "shown",
  providerLabel: "OpenAI",
  model: "model-a",
  draftText: "Sends to OpenAI, model-a.",
  researchText: "Sends to OpenAI, model-a, including its web search.",
  icon: "cloud",
};
export const source = (change: Partial<PostContext> = {}): PostContext => ({
  origin: "pasted",
  text: "A stored post.",
  target: null,
  comments: [],
  isShortened: false,
  hasMedia: false,
  ...change,
});
export const TEXTS = {
  insight: "A thought.",
  question: "A question with [your own example]?",
  counterpoint: "Another view.",
} as const;
const drafts = [
  { draftId: "one", angle: "insight", text: TEXTS.insight },
  { draftId: "two", angle: "question", text: TEXTS.question },
  { draftId: "three", angle: "counterpoint", text: TEXTS.counterpoint },
] as const;

export const workspaceWith = (
  edits: Partial<Record<"one" | "two" | "three", string>> = {},
  change: Partial<Workspace> = {},
): Workspace => ({
  task: "comment",
  source: source(),
  draftSet: {
    setId: "set-0",
    isUsed: false,
    drafts: drafts.map((one) => ({ ...one, editedText: edits[one.draftId] ?? null })),
  },
  research: null,
  ...change,
});

type Options = Partial<
  Readonly<{
    workspace: Workspace | null;
    incoming: Incoming | null;
    samples: readonly string[];
  }> &
    Pick<ComponentProps<typeof DraftTab>, "page"> &
    Readonly<{ budget: { maxChars: number; maxBytes: number | null } }>
>;

export const requests: Record<string, unknown>[] = [];
export const sendMessage = vi.fn();
export const writeText = vi.fn();
export const onStored = vi.fn();
let ports: ReturnType<typeof createFakePort>[] = [];

/** Call it in `beforeEach`. */
export function prepareDraftTab() {
  ports = [];
  requests.length = 0;
  for (const mock of [sendMessage, writeText, onStored]) mock.mockReset();
  sendMessage.mockResolvedValue({ v: 1, ok: true, data: {} });
  writeText.mockResolvedValue(undefined);
  vi.stubGlobal("chrome", {
    runtime: {
      sendMessage,
      connect: ({ name }: { name: string }) => {
        const port = createFakePort(undefined, name);
        port.worker.onMessage.addListener((request: Record<string, unknown>) => {
          requests.push(request);
        });
        ports.push(port);
        return port.screen;
      },
    },
  });
  userEvent.setup();
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(writeText as () => Promise<void>);
}

const Tab = ({ page = "unknown", ...options }: Options) => {
  const work = useDraftWork({
    tabId: TAB,
    workspace: options.workspace ?? null,
    incoming: options.incoming ?? null,
    destination,
    budget: options.budget ?? { maxChars: 12_000, maxBytes: null },
    ...(options.samples && { samples: options.samples }),
    isOff: page === "messaging",
    onStored,
  });
  return <DraftTab work={work} destination={destination} page={page} onOpenApp={() => undefined} />;
};

export function show(options: Options = {}) {
  const view = render(<Tab {...options} />, { wrapper: StrictMode });
  return { change: (next: Options) => view.rerender(<Tab {...next} />) };
}

export const user = userEvent.setup({ writeToClipboard: false });
export const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
export const press = (name: string) => user.click(button(name));
export const field = (name: string) => screen.getByLabelText<HTMLTextAreaElement>(name);
/** The job that was started last answers with this event. */
export const answer = (fields: object) =>
  act(async () => {
    const event = { v: 1, requestId: requests.at(-1)?.requestId, ...fields } as JobEvent;
    ports.at(-1)?.worker.postMessage(event);
    await Promise.resolve();
  });
export const fail = (error: AppError) => answer({ type: "error", error });
export const messages = (type: string) =>
  sendMessage.mock.calls
    .map(([message]) => message as Record<string, unknown>)
    .filter((one) => one.type === type);
