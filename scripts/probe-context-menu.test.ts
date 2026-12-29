import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Click, problemsOf, startScreen } from "./probe-context-menu.mjs";

const POST = "https://www.linkedin.com/feed/update/1/";
const CHAT = "https://www.linkedin.com/messaging/thread/1/";
const click = (pageUrl?: string): Click => ({
  menuItemId: "use-selection",
  pageUrl,
  selectionText: "Selected words",
});
const GOOD = { post: click(POST), chat: click(CHAT), elsewhere: null, isPanelOpen: true };

describe("what the probe accepts", () => {
  it("the item on LinkedIn only, each time with the address that the page shows", () => {
    expect(problemsOf(GOOD)).toEqual([]);
  });

  it.each([
    ["no item on a post", { post: null }, /post: .*did not come/],
    ["no item in a chat", { chat: null }, /messages: .*did not come/],
    ["no address", { chat: click() }, /messages: .*address was undefined/],
    ["the address before the last step", { chat: click(POST) }, /messages: .*feed\/update/],
    ["another item", { post: { ...click(POST), menuItemId: "x" } }, /post: .*item was x/],
    ["no text", { post: { ...click(POST), selectionText: "" } }, /post: .*text was ""/],
    ["the item on another site", { elsewhere: click("http://a.test/") }, /another site/],
    ["a closed panel", { isPanelOpen: false }, /panel/],
  ])("reports %s", (_, change, problem) => {
    const problems = problemsOf({ ...GOOD, ...change });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(problem);
  });
});

it("without a screen of its own it fails, and says that nothing was checked", () => {
  const { status, stderr } = spawnSync(process.execPath, ["scripts/probe-context-menu.mjs"], {
    encoding: "utf8",
    env: { PATH: "/nowhere" },
  });
  expect(status).toBe(1);
  expect(stderr).toMatch(/Not checked[^\n]*Xvfb/);
});

describe("the screen", () => {
  let folder = "";
  const temporary = () => join(folder, "tmp");
  /** Writes down how it was started, and runs until somebody stops it. */
  const madeUpXvfb = (words: string) => `#!${process.execPath}
    const fs = require("node:fs");
    process.on("SIGTERM", () => {
      fs.writeFileSync(${JSON.stringify(folder)} + "/stopped", "");
      process.exit(0);
    });
    fs.writeFileSync(${JSON.stringify(folder)} + "/started.json", JSON.stringify(process.argv));
    ${words}
    setInterval(() => {}, 1_000);`;
  const isStarted = () => existsSync(join(folder, "started.json"));
  const isStopped = () => existsSync(join(folder, "stopped"));

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "luddy-probe-test-"));
    mkdirSync(temporary());
    vi.stubEnv("PATH", `${folder}${delimiter}${process.env.PATH}`);
    vi.stubEnv("TMPDIR", temporary());
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true, force: true });
  });
  const use = (words: string) =>
    writeFileSync(join(folder, "Xvfb"), madeUpXvfb(words), { mode: 0o755 });

  it("opens only for a program that knows its cookie, and leaves nothing behind", async () => {
    use('fs.writeSync(3, "77\\n");');
    const screen = await startScreen(new AbortController().signal);

    const { DISPLAY, XAUTHORITY = "" } = screen.env;
    const args = JSON.parse(readFileSync(join(folder, "started.json"), "utf8")) as string[];
    expect(DISPLAY).toBe(":77");
    expect(args[args.indexOf("-auth") + 1]).toBe(XAUTHORITY);
    expect(statSync(XAUTHORITY).mode & 0o777).toBe(0o600);
    const cookie = readFileSync(XAUTHORITY);
    expect(cookie.includes("MIT-MAGIC-COOKIE-1")).toBe(true);
    expect(new Set(cookie.subarray(-16)).size).toBeGreaterThan(4);

    await screen.stop();
    expect(isStopped()).toBe(true);
    expect(readdirSync(temporary())).toEqual([]);
  });

  it("goes away when the probe is told to stop", async () => {
    use("");
    const probe = spawn(process.execPath, ["scripts/probe-context-menu.mjs"], { stdio: "ignore" });
    const ended = once(probe, "exit");
    await vi.waitFor(() => expect(isStarted()).toBe(true), { timeout: 4_000 });
    probe.kill("SIGTERM");

    expect(await ended).toEqual([1, null]);
    expect(isStopped()).toBe(true);
    expect(readdirSync(temporary())).toEqual([]);
  });
});
