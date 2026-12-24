/**
 * A Luddy that is set up, for every end-to-end test that starts after the setup.
 */
import { madeUpAnswer } from "../../mock-provider/answers";
import { test as base } from "./fixtures";
import { type Setup, setUp } from "./set-up";

type SetupFixtures = {
  /** Sets Luddy up as the user would. The connection test is not in the request log afterwards. */
  readyExtension: (setup: Setup) => Promise<void>;
};

export const test = base.extend<SetupFixtures>({
  readyExtension: async ({ context, extensionId, provider }, use) => {
    await use(async (setup) => {
      const app = await context.newPage();
      await app.goto(`chrome-extension://${extensionId}/app.html#/data`);
      const answers = { kind: "success", content: madeUpAnswer } as const;
      await provider.during(answers, () => setUp(app, setup));
      await app.close();
    });
  },
});

export { expect } from "./fixtures";
export { MADE_UP_KEY, type Setup } from "./set-up";
