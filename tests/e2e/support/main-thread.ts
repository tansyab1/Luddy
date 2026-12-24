/**
 * The tasks of one page's main thread, with the time that passed and the processor time that they
 * used. Only the first is in the budget. The second shows if a long one was work or waiting for a core.
 */
import type { Page } from "@playwright/test";

type TraceEvent = Readonly<{
  name: string;
  pid: number;
  tid: number;
  /** Microseconds, as the next two. `tdur` counts only while the thread had a core. */
  ts: number;
  dur?: number;
  tdur?: number;
  args?: { data?: { url?: string } };
}>;
export type Task = Readonly<{
  wallMs: number;
  cpuMs: number;
  /** Code of the extension ran in it, alone or beside work of the page. */
  hasLuddy: boolean;
  /** The longest pieces of it, to tell what it did. */
  parts: string;
}>;

const MARK = "luddy-main-thread";
const CATEGORIES = ["toplevel", "blink.user_timing", "devtools.timeline"];

export async function tasksDuring(page: Page, work: () => Promise<void>): Promise<readonly Task[]> {
  const session = await page.context().newCDPSession(page);
  let events: readonly TraceEvent[] = [];
  session.on("Tracing.dataCollected", ({ value }) => {
    events = [...events, ...(value as unknown as TraceEvent[])];
  });
  await session.send("Tracing.start", {
    traceConfig: { includedCategories: CATEGORIES },
    transferMode: "ReportEvents",
  });
  // The mark tells which of the browser's many threads is the one of this page.
  await page.evaluate((name) => performance.mark(name), MARK);
  await work();
  const isDone = new Promise((resolve) => session.once("Tracing.tracingComplete", resolve));
  await session.send("Tracing.end");
  await isDone;
  await session.detach();
  const mark = events.find(({ name }) => name === MARK);
  if (!mark) throw new Error("The page's main thread is not in the trace");
  const own = events.filter(({ pid, tid }) => pid === mark.pid && tid === mark.tid);
  return own.filter(({ name }) => /RunTask$/.test(name)).map((task) => describe(task, own));
}

const isLuddys = ({ args }: TraceEvent) => args?.data?.url?.startsWith("chrome-extension:");
const inMs = (microseconds = 0) => microseconds / 1000;

function describe(task: TraceEvent, events: readonly TraceEvent[]): Task {
  const end = task.ts + (task.dur ?? 0);
  const inside = events.filter((one) => one !== task && one.ts >= task.ts && one.ts < end);
  const parts = inside
    .toSorted((one, other) => (other.dur ?? 0) - (one.dur ?? 0))
    .slice(0, 6)
    .map((one) => `${one.name}${isLuddys(one) ? " (Luddy)" : ""} ${inMs(one.dur).toFixed(1)}`);
  return {
    ...{ wallMs: inMs(task.dur), cpuMs: inMs(task.tdur) },
    ...{ hasLuddy: inside.some(isLuddys), parts: parts.join(", ") },
  };
}
