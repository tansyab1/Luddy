/** The draft of the privacy policy is only for builds that have no address of the real one. */
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, expect, it } from "vitest";
import { copyProject } from "../setup/project-copy";

const BUILD_LIMIT_MS = 120_000;
const LUDDY_PRIVACY_POLICY_URL = "https://policy.luddy.madeup/privacy";

let folder = "";
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "luddy-privacy-draft-"));
  copyProject(folder);
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

it.each([
  ["production", "without an address holds the draft", {}, true],
  ["e2e", "without an address holds the draft", {}, true],
  ["production", "with an address leaves it out", { LUDDY_PRIVACY_POLICY_URL }, false],
  ["e2e", "with an address leaves it out", { LUDDY_PRIVACY_POLICY_URL }, false],
])(
  "a %s build %s",
  async (mode, _name, address, isThere) => {
    const build = `import { build } from "wxt"; await build({ mode: "${mode}" });`;
    const { PATH, HOME } = process.env;
    await promisify(execFile)(process.execPath, ["--input-type=module", "-e", build], {
      cwd: folder,
      env: { PATH, HOME, ...address },
    });

    const built = join(folder, `.output/${mode}/chrome-mv3`);
    expect(existsSync(join(built, "app.html"))).toBe(true);
    expect(existsSync(join(built, "icon"))).toBe(true);
    expect(existsSync(join(built, "privacy-draft.html"))).toBe(isThere);
  },
  BUILD_LIMIT_MS,
);
