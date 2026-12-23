/** The components of the design system in a real browser. jsdom has no layout, colour or focus. */
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { AxeBuilder } from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";
import { build, type Rolldown } from "vite";

const ROOT = fileURLToPath(new URL("../gallery", import.meta.url));
/** Never leaves the browser: the test answers it with the files of the gallery. */
const ORIGIN = "https://gallery.invalid";
const TYPES: Readonly<Record<string, string>> = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  woff2: "font/woff2",
};

type Files = ReadonlyMap<string, string | Uint8Array>;

const test = base.extend<object, { files: Files }>({
  files: [
    async ({}, use) => {
      const { output } = (await build({
        root: ROOT,
        configFile: join(ROOT, "vite.config.ts"),
        logLevel: "error",
        build: { write: false },
      })) as Rolldown.RolldownOutput;
      const entries = output.map((file) => {
        const content = file.type === "chunk" ? file.code : file.source;
        return [`/${file.fileName}`, content] as const;
      });
      await use(new Map(entries));
    },
    { scope: "worker" },
  ],

  page: async ({ page, files }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => {
      const { pathname } = new URL(route.request().url());
      const path = pathname === "/" ? "/index.html" : pathname;
      const body = files.get(path);
      const contentType = TYPES[path.split(".").at(-1) ?? ""];
      if (body === undefined || !contentType) return route.abort();
      return route.fulfill({ contentType, body: Buffer.from(body) });
    });
    await page.goto(ORIGIN);
    await page.evaluate(() => document.fonts.ready);
    await use(page);
    expect(errors).toEqual([]);
  },
});

const group = (page: Page, name: string) => page.locator(`[data-gallery="${name}"]`);

async function seriousProblems(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(" ")}`);
}

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [320, 640]) {
    test.describe(`gallery, ${colorScheme}, ${width} px`, { tag: "@a11y" }, () => {
      test.use({ colorScheme, viewport: { width, height: 720 } });

      test("has no serious accessibility problem and no sideways scrolling", async ({ page }) => {
        expect(await seriousProblems(page)).toEqual([]);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);
      });

      test("stays accessible with an open list and an open dialog", async ({ page }) => {
        await group(page, "select").getByRole("combobox").first().click();
        await expect(page.getByRole("listbox")).toBeVisible();
        expect(await seriousProblems(page)).toEqual([]);
        await page.keyboard.press("Escape");

        await page.getByRole("button", { name: "Open while it fails" }).click();
        // Its overlay fades in, and axe would measure the colours on the way.
        await expect(page.getByRole("alertdialog").locator("..")).toHaveCSS("opacity", "1");
        expect(await seriousProblems(page)).toEqual([]);
      });
    });
  }
}

test("keyboard: a dialog gives the focus back", { tag: "@a11y" }, async ({ page }) => {
  const opener = page.getByRole("button", { name: "Open the dialog" });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();

  await page.keyboard.press("Escape");

  await expect(opener).toBeFocused();
});

test("a click on the preview of a closed row opens the row", async ({ page }) => {
  const ledger = group(page, "accordion");
  const row = ledger.getByRole("button", { name: "Ask a question" }).first();
  const preview = ledger.getByText(/^Do small teams/).first();
  await preview.scrollIntoViewIfNeeded();
  const box = await preview.boundingBox();
  expect(box).not.toBeNull();

  // Not `preview.click()`: the row's button lies over the text on purpose.
  await page.mouse.click((box?.x ?? 0) + 5, (box?.y ?? 0) + 5);

  await expect(row).toHaveAttribute("aria-expanded", "true");
});

test("the draft field grows with its text up to 240 px", async ({ page }) => {
  const draft = group(page, "textarea").getByLabel("Draft", { exact: true });
  const height = async () => (await draft.boundingBox())?.height;
  await draft.fill("One line");
  expect(await height()).toBe(96);

  await draft.fill("A line\n".repeat(40));

  await expect.poll(height).toBe(240);
});
