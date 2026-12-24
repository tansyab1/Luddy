/** Web Vitals of Luddy's own pages, measured in the page itself (architecture §8). */
import type { Page } from "@playwright/test";

const TBT_WINDOW_MS = 5_000;
const LONG_TASK_MS = 50;

type Entry = PerformanceEntry &
  Readonly<{ value?: number; hadRecentInput?: boolean; interactionId?: number }>;
type Seen = { lcp: number; cls: number; longTasks: [start: number, length: number][]; inp: number };
type Watched = typeof globalThis & { luddyVitals?: Seen };

/** For `addInitScript`: it listens from the first moment of the page. */
function watch(): void {
  const seen: Seen = { lcp: 0, cls: 0, longTasks: [], inp: 0 };
  (globalThis as Watched).luddyVitals = seen;
  const on = (type: string, take: (entry: Entry) => void, options: object = {}) =>
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) take(entry);
    }).observe({ type, buffered: true, ...options });
  on("largest-contentful-paint", ({ startTime }) => (seen.lcp = startTime));
  on("layout-shift", ({ value = 0, hadRecentInput }) => {
    if (!hadRecentInput) seen.cls += value;
  });
  on("longtask", ({ startTime, duration }) => seen.longTasks.push([startTime, duration]));
  on(
    "event",
    ({ interactionId, duration }) => {
      if (interactionId) seen.inp = Math.max(seen.inp, duration);
    },
    { durationThreshold: 16 },
  );
}

export const watchVitals = (page: Page) => page.addInitScript(watch);

/** Waits until 5 s after the load, the end of the time in which long tasks count. */
export async function vitalsOf(page: Page) {
  const { fcp, end, seen } = await page.evaluate(async (windowMs) => {
    const [navigation] = performance.getEntriesByType("navigation");
    const until = ((navigation as PerformanceNavigationTiming).loadEventEnd || 0) + windowMs;
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, until - performance.now())));
    const [paint] = performance.getEntriesByName("first-contentful-paint");
    const { luddyVitals } = globalThis as Watched;
    return { fcp: paint?.startTime ?? Number.NaN, end: until, seen: luddyVitals };
  }, TBT_WINDOW_MS);
  if (!seen || seen.lcp === 0) throw new Error("The page has painted nothing that counts");
  const tbt = seen.longTasks
    .filter(([start]) => start >= fcp && start <= end)
    .reduce((sum, [, length]) => sum + Math.max(0, length - LONG_TASK_MS), 0);
  return { fcp, lcp: seen.lcp, cls: seen.cls, tbt };
}

/** The slowest interaction so far. 0 means that each took less than 16 ms. */
export const slowestInteraction = (page: Page) =>
  page.evaluate(async () => {
    // Its entry comes after the next frame.
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 100)));
    return (globalThis as Watched).luddyVitals?.inp ?? Number.NaN;
  });
