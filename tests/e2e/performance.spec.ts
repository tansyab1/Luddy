/**
 * T-074: the budgets of architecture §8 (NR-001, NR-002, NR-003), measured with the mock. File sizes
 * are checked by `pnpm size`. Numbers of different machines cannot be compared, so each line names the
 * load. If a budget is not met, that is a finding: the limit stays.
 */
import type { Page } from "@playwright/test";
import { DRAFTS, madeUpAnswer } from "../mock-provider/answers";
import type { MockRequest } from "../mock-provider/format";
import { expectWithin, note, noteMachine, percentile } from "./support/budgets";
import { HAS_IN_PAGE } from "./support/build";
import { cardIn, openBare, openLinkedIn, startTrigger, triggersIn } from "./support/in-page";
import { type Task, tasksDuring } from "./support/main-thread";
import { openPanelPage } from "./support/screens";
import { expect, test } from "./support/setup";
import { slowestInteraction, vitalsOf, watchVitals } from "./support/vitals";

const TASK_MAX_MS = 50;
const ADDED_CLS_MAX = 0.01;
const LOADING_MAX_MS = 200;
const OVERHEAD_MAX_MS = 300;
const PAGE_BUDGETS = { fcp: 1_500, lcp: 2_500, cls: 0.1, tbt: 200, inp: 200 };
const P95 = 0.95;
/** For the measuring itself, which repeats everything. No budget depends on it. */
test.describe.configure({ timeout: 180_000 });

const PANEL = { mode: "side-panel", provider: "openai" } as const;
const POST = "Small teams ship more often. In our last survey they released twice as often.";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const longestOf = (tasks: readonly Task[]) =>
  tasks.toSorted((one, other) => other.wallMs - one.wallMs);
const middle = (values: readonly number[]) =>
  `median ${percentile(values, 0.5).toFixed(0)}, most ${Math.max(...values).toFixed(0)}`;

test.describe("in LinkedIn's page", { tag: "@perf" }, () => {
  test.skip(!HAS_IN_PAGE, "This build has no part in the page");
  const IN_PAGE = { ...PANEL, mode: "in-page" } as const;

  test("the trigger: no task over 50 ms, no layout shift (NR-001)", async ({
    context,
    worker,
    readyExtension,
  }) => {
    await readyExtension(IN_PAGE);
    const measure = async (withLuddy: boolean) => {
      const page = await openBare({ context, worker }, "feed");
      const shift = page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            let sum = 0;
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries())
                sum += (entry as { value?: number }).value ?? 0;
            }).observe({ type: "layout-shift" });
            document.addEventListener("luddy-test-end", () => resolve(sum));
          }),
      );
      const tasks = await tasksDuring(page, async () => {
        if (withLuddy) await startTrigger(worker, page);
        // As when a person scrolls: LinkedIn adds more posts, ten times.
        await page.evaluate(async () => {
          const posts = [...document.querySelectorAll("main [data-urn]")];
          for (let count = 0; count < 60; count += 1) {
            const more = posts[count % posts.length]?.cloneNode(true) as HTMLElement;
            more.querySelectorAll("[data-luddy]").forEach((one) => one.remove());
            more.dataset.urn = `urn:li:activity:${count}999`;
            document.querySelector("main")?.append(more);
            // Luddy only looks at posts that come near the visible part.
            more.scrollIntoView();
            // One at a time, so that a long task is not this script.
            await new Promise((resolve) => setTimeout(resolve, 60));
          }
        });
        if (withLuddy) await expect.poll(() => triggersIn(page).count()).toBeGreaterThan(2);
        await page.waitForTimeout(1_000);
      });
      await page.evaluate(() => document.dispatchEvent(new Event("luddy-test-end")));
      const cls = await shift;
      if (withLuddy) await noteMachine(page);
      await page.close();
      return { cls, tasks };
    };
    const bare = await measure(false);
    const luddy = await measure(true);
    const [longest] = longestOf(luddy.tasks);
    const [own] = longestOf(luddy.tasks.filter((task) => task.hasLuddy));
    // Without this, a trace that does not name Luddy's code would look like a good result.
    expect(own, "the trace shows Luddy's code").toBeDefined();
    note(`Luddy's longest task: ${own?.wallMs.toFixed(1)} ms: ${own?.parts}`);
    note(
      `the longest task of the same page without Luddy: ${longestOf(bare.tasks)[0]?.wallMs.toFixed(1)} ms`,
    );
    expectWithin({
      ...{ name: "Trigger, longest task", value: longest?.wallMs ?? Number.NaN },
      ...{ limit: TASK_MAX_MS, unit: "ms" },
      beside: `processor time ${longest?.cpuMs.toFixed(1)}: ${longest?.parts}`,
    });
    const added = Math.max(0, luddy.cls - bare.cls);
    expectWithin({ name: "Trigger, added CLS", value: added, limit: ADDED_CLS_MAX, unit: "" });
  });

  test("the card: something is there at once after a click (NR-002)", async ({
    context,
    readyExtension,
  }) => {
    await readyExtension(IN_PAGE);
    const times: number[] = [];
    for (let run = 0; run < 10; run += 1) {
      const page = await openLinkedIn({ context }, "card-widths");
      await expect(triggersIn(page)).toHaveCount(3);
      const shown = untilShown(page, "[data-luddy=card]");
      await triggersIn(page).first().click();
      times.push(await shown);
      await expect(cardIn(page)).toBeVisible();
      await page.close();
    }
    expectWithin({
      ...{ name: "Card frame after a click, p95 of 10", value: percentile(times, P95) },
      ...{ limit: LOADING_MAX_MS, unit: "ms", beside: middle(times) },
    });
  });
});

/** From the click to the frame that shows the first element of `selector`. */
const untilShown = (page: Page, selector: string): Promise<number> =>
  page.evaluate(
    (wanted) =>
      new Promise<number>((resolve) => {
        let clickedAt = Number.NaN;
        addEventListener("click", ({ timeStamp }) => (clickedAt = timeStamp), {
          capture: true,
          once: true,
        });
        const watcher = new MutationObserver(() => {
          if (Number.isNaN(clickedAt) || !document.querySelector(wanted)) return;
          watcher.disconnect();
          requestAnimationFrame(() => resolve(performance.now() - clickedAt));
        });
        watcher.observe(document, { childList: true, subtree: true, attributes: true });
      }),
    selector,
  );

test.describe("in Luddy's own pages", { tag: "@perf" }, () => {
  test("the loading state is there within 200 ms (NR-002)", async ({
    context,
    extensionId,
    provider,
    readyExtension,
  }) => {
    await readyExtension({ ...PANEL, search: "native" });
    provider.use({ kind: "never" });
    const panel = await openPanelPage(context, extensionId);
    await panel.getByLabel("Post text").fill(POST);
    const RUNS = 20;
    const loading = async (start: string) => {
      const times: number[] = [];
      for (let run = 0; run < RUNS; run += 1) {
        const shown = untilShown(panel, "[role=status] ~ *, [data-slot=skeleton]");
        await button(panel, start).click();
        times.push(await shown);
        await button(panel, "Cancel").click();
        await expect(button(panel, start)).toBeVisible();
      }
      return times;
    };
    const times = await loading("Draft comments");
    expectWithin({
      ...{ name: `Drafts, loading state, p95 of ${RUNS}`, value: percentile(times, P95) },
      ...{ limit: LOADING_MAX_MS, unit: "ms", beside: middle(times) },
    });
    await noteMachine(panel);
  });

  test("Luddy adds at most 300 ms to the provider's time, p95 of 50 (NR-003)", async ({
    context,
    extensionId,
    provider,
    readyExtension,
  }) => {
    await readyExtension(PANEL);
    let answer = 0;
    // Each answer is another one, so the page can tell when the new one is there.
    const content = (request: MockRequest) => {
      const usual: unknown = madeUpAnswer(request);
      return { ...(usual as typeof DRAFTS), insight: `Answer ${(answer += 1)}. ${DRAFTS.insight}` };
    };
    provider.use({ kind: "success", content });
    const panel = await openPanelPage(context, extensionId);
    await panel.getByLabel("Post text").fill(POST);
    const RUNS = 50;
    const before: number[] = [];
    const after: number[] = [];
    for (let run = 1; run <= RUNS; run += 1) {
      const whole = panel.evaluate(
        (wanted) =>
          new Promise<{ clicked: number; shown: number }>((resolve) => {
            let clicked = Number.NaN;
            const capture = { capture: true, once: true };
            addEventListener("click", ({ timeStamp }) => (clicked = timeStamp), capture);
            const look = () => {
              const fields = [...document.querySelectorAll("textarea")];
              if (!fields.some(({ value }) => value.startsWith(wanted))) {
                return requestAnimationFrame(look);
              }
              // As the clock of the mock.
              const at = (time: number) => performance.timeOrigin + time;
              return resolve({ clicked: at(clicked), shown: at(performance.now()) });
            };
            look();
          }),
        `Answer ${run}.`,
      );
      await button(panel, run === 1 ? "Draft comments" : "New drafts").click();
      const { clicked, shown } = await whole;
      const { startedAt = Number.NaN, endedAt } = provider.requests().at(-1) ?? {};
      before.push(startedAt - clicked);
      after.push(shown - (endedAt ?? Number.NaN));
    }
    expect(provider.requests()).toHaveLength(RUNS);
    const own = before.map((time, run) => time + (after[run] ?? Number.NaN));
    note(`before the request: ${middle(before)} ms; after the answer: ${middle(after)} ms`);
    expectWithin({
      ...{ name: `Own overhead of a request, p95 of ${RUNS}`, value: percentile(own, P95) },
      ...{ limit: OVERHEAD_MAX_MS, unit: "ms", beside: middle(own) },
    });
    await noteMachine(panel);
  });

  for (const [name, path] of [
    ["App page", "app.html#/data"],
    ["Side panel page", "sidepanel.html"],
  ] as const) {
    test(`${name}: FCP, LCP, CLS, TBT and INP (NR-002)`, async ({
      context,
      extensionId,
      readyExtension,
    }) => {
      await readyExtension(PANEL);
      const LOADS = 3;
      const loads: Awaited<ReturnType<typeof vitalsOf>>[] = [];
      let slowest = 0;
      for (let load = 0; load < LOADS; load += 1) {
        const page = await context.newPage();
        await watchVitals(page);
        await page.goto(`chrome-extension://${extensionId}/${path}`);
        loads.push(await vitalsOf(page));
        await (name === "App page" ? useApp(page) : usePanel(page));
        slowest = Math.max(slowest, await slowestInteraction(page));
        if (load === LOADS - 1) await noteMachine(page);
        await page.close();
      }
      // The worst of the loads counts, not the middle one.
      for (const item of ["fcp", "lcp", "cls", "tbt"] as const) {
        const values = loads.map((one) => one[item]);
        const unit = item === "cls" ? "" : "ms";
        const beside = `each load: ${values.map((one) => Math.round(one * 1000) / 1000).join(", ")}`;
        const [value, limit] = [Math.max(...values), PAGE_BUDGETS[item]];
        expectWithin({ name: `${name}, ${item.toUpperCase()}`, value, limit, unit, beside });
      }
      const inp = { name: `${name}, INP`, value: slowest, limit: PAGE_BUDGETS.inp } as const;
      expectWithin({ ...inp, unit: "ms", beside: "0 stands for less than 16" });
    });
  }
});

async function useApp(page: Page): Promise<void> {
  await button(page, "Delete OpenAI key").click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Your voice" }).first().click();
  await page.getByRole("textbox").first().pressSequentially("Supply chains and small teams");
}
async function usePanel(page: Page): Promise<void> {
  await page.getByLabel("Post text").pressSequentially("Small teams ship more often.");
  await page.getByRole("tab", { name: "Research" }).click();
  await page.getByRole("tab", { name: "Draft" }).click();
}
