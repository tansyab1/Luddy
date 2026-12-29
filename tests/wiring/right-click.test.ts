/** The click of the end-to-end tests on the real screen, with a made-up python3. */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { rightClick } from "../e2e/support/context-menu";

it("a click that never ends fails the test in time", () => {
  const programs = mkdtempSync(join(tmpdir(), "luddy-python-"));
  try {
    const stubborn = `#!${process.execPath}\nprocess.on("SIGTERM", () => {});setInterval(() => {}, 1_000);`;
    writeFileSync(join(programs, "python3"), stubborn, { mode: 0o755 });
    expect(() => {
      rightClick([1, 2], { PATH: programs }, 300);
    }).toThrow(/ETIMEDOUT/);
  } finally {
    rmSync(programs, { recursive: true, force: true });
  }
}, 5_000);
