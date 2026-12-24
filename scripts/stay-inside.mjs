/**
 * Loaded before the release build. Node looks for a package in every folder above, up to the root of
 * the disk. A build of one commit must not find anything there, so it stops instead.
 */
import { realpathSync } from "node:fs";
import { registerHooks } from "node:module";
import { sep } from "node:path";
import { fileURLToPath } from "node:url";

const FOLDER = realpathSync(process.cwd()) + sep;

registerHooks({
  resolve(specifier, context, next) {
    const found = next(specifier, context);
    if (found.url.startsWith("file:") && !fileURLToPath(found.url).startsWith(FOLDER)) {
      throw new Error(`${specifier} lies outside the build folder: ${found.url}`);
    }
    return found;
  },
});
