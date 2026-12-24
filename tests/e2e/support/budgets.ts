/**
 * Budgets of architecture §8. Each one is an assertion that also prints what was measured, with the
 * load of the machine, so that a number is never read without it. A budget is never raised here.
 */
import { availableParallelism, loadavg } from "node:os";
import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

export const sorted = (values: readonly number[]) => values.toSorted((one, other) => one - other);
/** The nearest-rank percentile. */
export const percentile = (values: readonly number[], share: number): number =>
  sorted(values)[Math.max(0, Math.ceil(values.length * share) - 1)] ?? Number.NaN;

const say = (line: string) => process.stdout.write(`  ${line}\n`);
const shown = (value: number) => String(Math.round(value * 1000) / 1000);
const load = () => `load ${loadavg()[0]?.toFixed(0)} on ${availableParallelism()} cores`;

export type Budget = Readonly<{
  name: string;
  value: number;
  limit: number;
  unit: "ms" | "";
  /** More numbers that help to read this one. */
  beside?: string;
}>;

/** At the limit is within it. */
export function expectWithin({ name, value, limit, unit, beside }: Budget): void {
  const words = `${name}: ${shown(value)} of ${limit} ${unit}`.trim();
  const isWithin = value <= limit;
  say(`${isWithin ? "ok  " : "OVER"} ${words}${beside ? ` (${beside})` : ""}, ${load()}`);
  expect.soft(isWithin, `${words}, ${load()}`).toBe(true);
}

export const note = (line: string) => say(`note ${line}, ${load()}`);

const FIXED_ROUNDS = 40;

/**
 * The same small piece of work again and again, in the page that is measured. On a quiet machine every
 * round takes the same time. What the slow rounds take longer is the machine, not Luddy.
 */
export async function noteMachine(page: Page): Promise<void> {
  const times = await page.evaluate(async (rounds) => {
    const work = () => {
      const start = performance.now();
      let sum = 0;
      for (let step = 0; step < 4_000_000; step += 1) sum = (sum * 31 + step) % 1_000_003;
      return performance.now() - start + (sum < 0 ? 1 : 0);
    };
    const all: number[] = [];
    for (let round = 0; round < rounds; round += 1) {
      all.push(work());
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    return all;
  }, FIXED_ROUNDS);
  const [least, median, late, most] = [0, 0.5, 0.95, 1].map((share) => percentile(times, share));
  note(
    `machine: the same work took ${[least, median, late, most].map((one) => shown(one ?? 0)).join(" / ")} ms (least / median / p95 / most)`,
  );
}
