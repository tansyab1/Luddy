/**
 * A browser in which nothing holds Luddy's worker. Playwright attaches itself to every service worker,
 * and Chrome never stops one with a debugger, so a test with it cannot tell if a long job survives.
 * Here the browser is a program of its own, and the test speaks to one page only.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { App } from "./set-up";

type TargetInfo = Readonly<{ type: string; url: string; attached: boolean }>;
type Reply = Readonly<{ id?: number; result?: unknown; error?: { message: string } }>;

async function until<T>(look: () => Promise<T | undefined> | T | undefined, what: string) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const found = await look();
    if (found !== undefined) return found;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Never came: ${what}`);
}

/** One connection of Chrome's own protocol. */
async function connect(address: string) {
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", () => reject(new Error("No connection")), { once: true });
  });
  let lastId = 0;
  const send = (method: string, params: object = {}): Promise<unknown> => {
    const id = (lastId += 1);
    return new Promise((resolve, reject) => {
      const listen = ({ data }: MessageEvent) => {
        const reply = JSON.parse(String(data)) as Reply;
        if (reply.id !== id) return;
        socket.removeEventListener("message", listen);
        if (reply.error) reject(new Error(`${method}: ${reply.error.message}`));
        else resolve(reply.result);
      };
      socket.addEventListener("message", listen);
      socket.send(JSON.stringify({ id, method, params }));
    });
  };
  return { send, close: () => socket.close() };
}

type Connection = Awaited<ReturnType<typeof connect>>;

/** The few things that a test does in a page, with real mouse and keyboard events. */
function pageOf({ send }: Connection) {
  const evaluate = async (work: unknown, argument?: unknown): Promise<unknown> => {
    const { result, exceptionDetails } = (await send("Runtime.evaluate", {
      expression: `(${String(work)})(${JSON.stringify(argument) ?? ""})`,
      ...{ awaitPromise: true, returnByValue: true },
    })) as { result: { value?: unknown }; exceptionDetails?: object };
    if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails));
    return result.value;
  };
  const press = async (selector: string, name: string) => {
    const place = await until(async () => {
      const found = await evaluate(
        ([query, text]: [string, string]) => {
          const all = [...document.querySelectorAll<HTMLElement>(query)];
          const one = all.find((each) => !text || each.textContent?.trim() === text);
          one?.scrollIntoView({ block: "center" });
          const box = one?.getBoundingClientRect();
          return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
        },
        [selector, name],
      );
      return (found ?? undefined) as { x: number; y: number } | undefined;
    }, `${selector} ${name}`);
    const mouse = { ...place, button: "left", clickCount: 1 };
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...mouse });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...mouse });
  };
  return {
    evaluate: evaluate as App["evaluate"],
    press,
    fill: async (selector: string, text: string) => {
      await press(selector, "");
      await send("Input.insertText", { text });
    },
    /** With one space for each gap, as a person reads it. */
    text: async () => String(await evaluate(() => document.body.innerText)).replaceAll(/\s+/g, " "),
  };
}

/** As Chrome makes it from the folder. Current Chromium has workers of its own beside Luddy's. */
const originOf = (folder: string) => {
  const digest = createHash("sha256").update(folder).digest("hex").slice(0, 32);
  const letters = [...digest].map((digit) => "abcdefghijklmnop"[Number.parseInt(digit, 16)]);
  return `chrome-extension://${letters.join("")}`;
};

type Options = Readonly<{ program: string; extension: string; hostRules: string }>;

export async function startUndebugged({ program, extension, hostRules }: Options) {
  const origin = originOf(extension);
  const profile = mkdtempSync(join(tmpdir(), "luddy-undebugged-"));
  const browser = spawn(
    program,
    [
      ...["--headless=new", "--no-sandbox", "--no-first-run", "--disable-gpu"],
      ...["--disable-background-networking", "--disable-component-update", "--disable-sync"],
      ...["--remote-debugging-port=0", "--ignore-certificate-errors", "--password-store=basic"],
      `--user-data-dir=${profile}`,
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      `--host-resolver-rules=${hostRules}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const hasEnded = new Promise((resolve) => browser.once("exit", resolve));
  const stop = async () => {
    browser.kill();
    await hasEnded;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  try {
    const portFile = join(profile, "DevToolsActivePort");
    const [port, path] = await until(() => {
      const lines = existsSync(portFile) ? readFileSync(portFile, "utf8").split("\n") : [];
      return lines.length > 1 ? lines : undefined;
    }, "the port of the browser");
    const { send } = await connect(`ws://127.0.0.1:${port}${path}`);
    /** What the browser says about Luddy's worker. Asking does not attach anything to it. */
    const worker = async (): Promise<TargetInfo | undefined> => {
      const { targetInfos } = (await send("Target.getTargets")) as { targetInfos: TargetInfo[] };
      return targetInfos.find(
        ({ type, url }) => type === "service_worker" && url.startsWith(`${origin}/`),
      );
    };
    await until(worker, "the worker");
    const open = async (address: string) => {
      const target = { url: `${origin}/${address}` };
      const { targetId } = (await send("Target.createTarget", target)) as { targetId: string };
      const page = pageOf(await connect(`ws://127.0.0.1:${port}/devtools/page/${targetId}`));
      const isLoaded = () => document.readyState === "complete" && Boolean(document.body.innerText);
      // Until the page exists there is nothing in which the question could run.
      await until(async () => {
        const answer = await page.evaluate(isLoaded).catch(() => false);
        return answer || undefined;
      }, address);
      return page;
    };
    return { open, worker, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
