/**
 * What a build needs, in a folder of its own. WXT writes `.wxt/tsconfig.json` at every build, and a
 * test that reads the settings of TypeScript at that moment finds half a file. A copy also lets a
 * test change what no test may change in the project itself.
 */
import { cpSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT = fileURLToPath(new URL("../..", import.meta.url));
const COPIED = [
  ...["src", "public", "scripts", "release", "package.json", "wxt.config.ts"],
  // For the release package, which installs what the lockfile names.
  ...["pnpm-lock.yaml", "pnpm-workspace.yaml"],
];

export function copyProject(folder: string): void {
  for (const name of COPIED) cpSync(join(PROJECT, name), join(folder, name), { recursive: true });
  symlinkSync(join(PROJECT, "node_modules"), join(folder, "node_modules"));
}
