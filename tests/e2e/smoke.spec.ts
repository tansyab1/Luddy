import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { DRAFT_TIMEOUT_CLOUD_MS } from "../../src/shared/config/limits";
import { TEST_LIMITS_KEY } from "../../src/shared/config/test-limits-key";
import { expect, test } from "./support/fixtures";
import { LINKEDIN_ORIGIN, OLLAMA_ORIGIN, PROVIDER_ORIGINS } from "./support/hosts";
import { shortenTimeLimits } from "./support/time-limits";

const UNLISTED = "https://unlisted.invalid/";

test("the extension's worker runs and its ID is known", async ({ worker, extensionId }) => {
  expect(extensionId).toMatch(/^[a-p]{32}$/);
  expect(await worker.evaluate(() => chrome.runtime.id)).toBe(extensionId);
  expect(await worker.evaluate(() => chrome.runtime.getManifest().manifest_version)).toBe(3);
});

test("the side panel page opens without an error", async ({ context, extensionId }) => {
  const page = await context.newPage();

  const response = await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);

  expect(response?.ok()).toBe(true);
});

test("LinkedIn's address is the local fixture server", async ({ context, linkedin }) => {
  const page = await context.newPage();

  const response = await page.goto(`${LINKEDIN_ORIGIN}/feed/`);

  expect(response?.headers()["x-luddy-fixture"]).toBe("linkedin");
  expect(linkedin.visits()).toContain("GET /feed/");
});

test.describe("a page cannot reach", () => {
  // A name that ends in .invalid can never belong to a real host.
  const addresses = [UNLISTED, "http://unlisted.invalid/", "https://192.0.2.1/"];

  for (const address of addresses) {
    test(address, async ({ context, guard }) => {
      const page = await context.newPage();

      await expect(page.goto(address)).rejects.toThrow("ERR_NAME_NOT_RESOLVED");

      expect(guard.take()).toEqual([`unexpected request: GET ${address}`]);
    });
  }
});

test.describe("the worker's requests", () => {
  // The production build has no right to any host until the user grants one.
  test.skip(({ buildMode }) => buildMode === "production", "needs the hosts of the e2e build");

  for (const origin of [...PROVIDER_ORIGINS, OLLAMA_ORIGIN]) {
    test(`${origin} is the mock provider`, async ({ worker, provider }) => {
      const status = await worker.evaluate(
        async (url) => (await fetch(url, { method: "POST", body: "{}" })).status,
        `${origin}/v1/responses`,
      );

      expect(status).toBe(200);
      expect(provider.requests()).toMatchObject([{ origin, format: "openai" }]);
    });
  }

  test("an unlisted host fails, and the harness reports it", async ({ worker, guard }) => {
    const result = await worker.evaluate(
      (url) => fetch(url).then(() => "answered", String),
      UNLISTED,
    );

    expect(result).toBe("TypeError: Failed to fetch");
    expect(guard.take()).toEqual([`unexpected request: GET ${UNLISTED}`]);
  });

  test("another server on this computer cannot be reached", async ({ worker, guard }) => {
    let visits = 0;
    const server = createServer((_, response) => {
      visits += 1;
      response.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

    const result = await worker.evaluate((url) => fetch(url).then(() => "answered", String), url);
    server.close();

    expect(result).toBe("TypeError: Failed to fetch");
    expect(visits).toBe(0);
    expect(guard.take()).toEqual([`unexpected request: GET ${url}`]);
  });
});

test.describe("the harness reports", () => {
  test("an error on a page", async ({ context, guard }) => {
    const page = await context.newPage();
    await page.goto(`${LINKEDIN_ORIGIN}/feed/`);

    await page.evaluate(() => setTimeout(() => void Promise.reject(new Error("made up")), 0));

    await expect.poll(guard.take).toEqual(["page error: made up"]);
  });

  test("an error in the worker", async ({ worker, guard }) => {
    await worker.evaluate(() => {
      setTimeout(() => {
        throw new Error("made up");
      }, 0);
      setTimeout(() => void Promise.reject(new Error("made up too")), 0);
    });

    const found: string[] = [];
    await expect.poll(() => found.push(...guard.take())).toBe(2);
    expect(found).toEqual([
      expect.stringContaining("worker error: Error: made up"),
      expect.stringContaining("worker error: Error: made up too"),
    ]);
  });

  test("a click and a submit that a script makes", async ({ context, guard }) => {
    const page = await context.newPage();
    await page.goto(`${LINKEDIN_ORIGIN}/feed/`);

    await page.evaluate(() => {
      document.querySelector("button")?.click();
      document.querySelector("form")?.requestSubmit();
    });

    const found: string[] = [];
    await expect.poll(() => found.push(...guard.take())).toBe(3);
    expect(found).toEqual([
      "spy activation: click on Post",
      "spy activation: submit on Comment",
      "spy activation: submit on Comment",
    ]);
  });

  test("nothing for a click of the user on a harmless control", async ({ context, guard }) => {
    const page = await context.newPage();
    await page.goto(`${LINKEDIN_ORIGIN}/feed/`);

    await page.getByRole("textbox", { name: "Comment" }).click();
    await page.keyboard.type("Hello");

    expect(guard.take()).toEqual([]);
  });
});

test.describe("the harness fails a test after", () => {
  // Each body passes, so only the shared fixture can make these tests fail.
  test.fail();

  test("an unexpected request", async ({ context }) => {
    const page = await context.newPage();
    await page.goto(UNLISTED).catch(() => null);
  });

  test("a page error", async ({ context }) => {
    const page = await context.newPage();
    const reported = context.waitForEvent("weberror");
    await page.evaluate(() => setTimeout(() => void Promise.reject(new Error("made up")), 0));
    await reported;
  });

  test("a spy activation", async ({ context, linkedin }) => {
    const page = await context.newPage();
    await page.goto(`${LINKEDIN_ORIGIN}/feed/`);
    await page.evaluate(() => document.querySelector("button")?.click());
    await expect.poll(() => linkedin.activations().length).toBeGreaterThan(0);
  });
});

test("the e2e build takes shorter time limits from a test", async ({ worker }) => {
  await shortenTimeLimits(worker, { DRAFT_TIMEOUT_CLOUD_MS: DRAFT_TIMEOUT_CLOUD_MS / 100 });

  expect(
    await worker.evaluate((key) => Reflect.get(globalThis, key) as unknown, TEST_LIMITS_KEY),
  ).toEqual({ DRAFT_TIMEOUT_CLOUD_MS: 600 });
});
