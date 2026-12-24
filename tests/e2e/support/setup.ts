/**
 * A Luddy that is set up, for every end-to-end test that starts after the setup.
 */
import { test as base } from "./fixtures";
import { type Setup, setUp } from "./set-up";

type SetupFixtures = {
  /** Sets Luddy up as the user would, but without a connection test: the request log stays empty. */
  readyExtension: (setup: Setup) => Promise<void>;
};

export const test = base.extend<SetupFixtures>({
  readyExtension: async ({ context, extensionId }, use) => {
    await use(async (setup) => {
      const app = await context.newPage();
      await app.goto(`chrome-extension://${extensionId}/app.html#/data`);
      await setUp(app, setup);
      await app.close();
    });
  },
});

export { expect } from "./fixtures";
export { MADE_UP_KEY, type Setup } from "./set-up";
