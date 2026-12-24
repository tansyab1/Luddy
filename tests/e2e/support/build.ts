/** What the build under test holds. The first release has no in-page part, and is swept as well. */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const fileOf = (name: string) =>
  fileURLToPath(new URL(`../../../.output/e2e/chrome-mv3/${name}`, import.meta.url));

/** False for `LUDDY_IN_PAGE=off pnpm build:e2e`. */
export const HAS_IN_PAGE = existsSync(fileOf("trigger.js"));
