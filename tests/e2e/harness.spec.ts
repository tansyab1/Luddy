/** What the shared fixtures promise: they start again only for a fault that is not Luddy's. */
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { extensionIdOf, startWithWorker } from "./support/browser-start";
import { launch } from "./support/fixtures";
import { LINKEDIN_ORIGIN } from "./support/hosts";
import { openFeed, openPage } from "./support/open-page";
import type { BrowserReport } from "./support/set-up";
import { expect, test, withReport } from "./support/setup";
import { setUp } from "./support/set-up";

test("the ID is known from the folder", ({ builtFolder, extensionId }) => {
  expect(extensionIdOf(builtFolder)).toBe(extensionId);
});

test("without a worker that answers, the start fails and is not tried again", async ({
  builtFolder,
  profile,
  linkedin,
  provider,
  launchOptions,
  channel,
}) => {
  const extension = `${profile}-silent`;
  cpSync(builtFolder, extension, { recursive: true });
  const path = join(extension, "manifest.json");
  const manifest = JSON.parse(readFileSync(path, "utf8")) as object;
  writeFileSync(path, JSON.stringify({ ...manifest, background: undefined }));
  const servers = { linkedin, provider };
  const start = { profile: `${profile}-other`, extension, servers, launchOptions, channel };
  let starts = 0;
  const notes: string[] = [];

  const started = startWithWorker({
    launch: () => {
      starts += 1;
      return launch(start);
    },
    extension,
    note: (words) => notes.push(words),
    seenMs: 500,
  });

  await expect(started)
    .rejects.toThrow(/Receiving end does not exist/)
    .finally(() => {
      for (const folder of [extension, start.profile]) rmSync(folder, { recursive: true });
    });
  expect(starts).toBe(1);
  expect(notes).toEqual([]);
});

test("a lost connection is reported in the browser's words, and the setup asks once", async ({
  context,
  extensionId,
  provider,
}) => {
  await provider.stop();
  const app = await context.newPage();
  await app.goto(`chrome-extension://${extensionId}/app.html#/data`);
  const taken: (readonly string[])[] = [];
  const watched = (report: BrowserReport): BrowserReport => ({
    takeFailures: async (options) => {
      const failures = await report.takeFailures(options);
      if (options.wait) taken.push(failures);
      return failures;
    },
  });

  const setup = withReport(context, (report) =>
    setUp(app, { mode: "side-panel", provider: "openai" }, watched(report)),
  );

  await expect(setup).rejects.toThrow(/The test failed.*ERR_CONNECTION_REFUSED/);
  expect(taken).toEqual([["net::ERR_CONNECTION_REFUSED"]]);
});

test("a page that cannot be opened for another reason is asked for once", async ({ context }) => {
  const page = await context.newPage();
  let asked = 0;
  await page.route("**/feed/", (route) => {
    asked += 1;
    return route.abort("connectionrefused");
  });

  await expect(openFeed(page)).rejects.toThrow(/^page\.goto: net::ERR_CONNECTION_REFUSED at /);
  expect(asked).toBe(1);
});

/** Chrome's own address for exactly this error. It fails as a real one does, with Chrome's page. */
const LOST = "chrome://network-error/-21";

test("a page is opened after changes of the network, each of which shows Chrome's own page", async ({
  context,
  linkedin,
}) => {
  const page = await context.newPage();
  const address = `${LINKEDIN_ORIGIN}/feed/`;
  const asked = [LOST, LOST, address];
  const notes: string[] = [];
  const losing = {
    goto: () => page.goto(asked.shift() ?? ""),
    on: page.on.bind(page),
    off: page.off.bind(page),
  };

  await openPage(losing, address, (words) => notes.push(words));

  expect(asked).toEqual([]);
  expect(notes).toHaveLength(2);
  expect(page.url()).toBe(address);
  await expect(page.getByRole("heading", { name: "Made-up feed" })).toBeVisible();
  expect(linkedin.visits().filter((one) => one === "GET /feed/")).toHaveLength(1);
});
