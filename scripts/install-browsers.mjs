/**
 * Installs the oldest Chrome that Luddy supports, for `pnpm test:e2e:116`. It is Google's official
 * "Chrome for Testing" archive. Playwright installs the current Chromium itself.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DOWNLOAD_LIMIT_MS = 600_000;

/**
 * Google publishes no SHA-256 for this archive. This one was computed on 2026-12-23 from a download
 * whose size and MD5 (4e2d3c87342be684d6688680afabe489) were those that Google's storage states in
 * the `content-length` and `x-goog-hash` headers of the same address.
 */
const RELEASE = {
  version: "116.0.5845.96",
  releaseUrl: "https://storage.googleapis.com/chrome-for-testing-public",
  archives: {
    "linux-x64": {
      path: "linux64/chrome-linux64.zip",
      program: "chrome-linux64/chrome",
      size: 145_898_081,
      sha256: "5d8ab1f999071b213d85e46ea4505d99df818b6fd0f8449e79710cb5403ba858",
    },
  },
};

/** Not `.tools/`: the secret scan reads that folder and takes strings in Chrome's files for keys. */
const FOLDER = fileURLToPath(new URL("../node_modules/.cache/luddy/chrome-116", import.meta.url));
export const CHROME_116_PATH = join(FOLDER, RELEASE.archives["linux-x64"].program);

/** @param {string} program @param {string} version */
function isInstalled(program, version) {
  try {
    return execFileSync(program, ["--version"], { encoding: "utf8" }).includes(version);
  } catch {
    return false; // Not there, or not a working program: it is installed again.
  }
}

/** @typedef {{ path: string, program: string, size: number, sha256: string }} Archive */

/** @param {string} url @param {Archive} expected */
async function download(url, { size, sha256 }) {
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_LIMIT_MS) });
  if (!response.ok) throw new Error(`${url} answered with status ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  if (archive.length !== size) {
    throw new Error(`Wrong size for ${url}: expected ${size}, found ${archive.length}`);
  }
  const found = createHash("sha256").update(archive).digest("hex");
  if (found !== sha256) {
    throw new Error(`Wrong checksum for ${url}: expected ${sha256}, found ${found}`);
  }
  return archive;
}

/**
 * @param {{
 *   folder: string,
 *   version: string,
 *   releaseUrl: string,
 *   platform: string,
 *   archives: Record<string, Archive>,
 * }} options
 * @returns {Promise<"installed" | "present">}
 */
export async function installChrome({ folder, version, releaseUrl, platform, archives }) {
  const pinned = archives[platform];
  if (!pinned) throw new Error(`No pinned Chrome ${version} for ${platform}.`);
  if (isInstalled(join(folder, pinned.program), version)) return "present";

  const archive = await download(`${releaseUrl}/${version}/${pinned.path}`, pinned);
  await mkdir(dirname(folder), { recursive: true });
  const work = await mkdtemp(join(dirname(folder), "unpack-"));
  try {
    const archivePath = join(work, "archive.zip");
    const unpacked = join(work, "unpacked");
    await writeFile(archivePath, archive);
    execFileSync("unzip", ["-q", archivePath, "-d", unpacked]);
    await rm(folder, { recursive: true, force: true });
    await rename(unpacked, folder);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  return "installed";
}

if (import.meta.main) {
  const result = await installChrome({
    ...RELEASE,
    folder: FOLDER,
    platform: `${process.platform}-${process.arch}`,
  });
  console.log(`Chrome for Testing ${RELEASE.version}: ${result}`);
}
