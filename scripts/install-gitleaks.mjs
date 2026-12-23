/**
 * Puts the pinned gitleaks into `.tools/`, for `pnpm secrets:scan` on a computer and in CI. The
 * archive is unpacked only if it has the SHA-256 that its makers published for this version.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DOWNLOAD_LIMIT_MS = 120_000;
const PROGRAM = "gitleaks";

/** From gitleaks_8.30.1_checksums.txt in the official release. Change it together with the version. */
const RELEASE = {
  version: "8.30.1",
  releaseUrl: "https://github.com/gitleaks/gitleaks/releases/download",
  checksums: {
    "linux-x64": {
      asset: "linux_x64",
      sha256: "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb",
    },
    "linux-arm64": {
      asset: "linux_arm64",
      sha256: "e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080",
    },
    "darwin-x64": {
      asset: "darwin_x64",
      sha256: "dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709",
    },
    "darwin-arm64": {
      asset: "darwin_arm64",
      sha256: "b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5",
    },
  },
};

/** @param {string} program @returns {string | null} the installed version, or null without one */
function installedVersion(program) {
  try {
    return execFileSync(program, ["version"], { encoding: "utf8" }).trim();
  } catch {
    return null; // Not there, or not a working program: it is installed again.
  }
}

/** @param {string} url */
async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_LIMIT_MS) });
  if (!response.ok) throw new Error(`${url} answered with status ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

/**
 * @typedef {{
 *   toolsFolder: string,
 *   version: string,
 *   checksums: Record<string, { asset: string, sha256: string }>,
 *   releaseUrl: string,
 *   platform: string,
 * }} Options
 * @param {Options} options
 * @returns {Promise<"installed" | "present">}
 */
export async function installGitleaks({ toolsFolder, version, checksums, releaseUrl, platform }) {
  const program = join(toolsFolder, PROGRAM);
  if (installedVersion(program) === version) return "present";

  const release = checksums[platform];
  if (!release) throw new Error(`No pinned gitleaks for ${platform}. Install ${version} by hand.`);
  const archive = await download(
    `${releaseUrl}/v${version}/gitleaks_${version}_${release.asset}.tar.gz`,
  );
  const found = createHash("sha256").update(archive).digest("hex");
  if (found !== release.sha256) {
    throw new Error(`Wrong checksum for gitleaks: expected ${release.sha256}, found ${found}`);
  }

  await mkdir(toolsFolder, { recursive: true });
  const unpacked = await mkdtemp(join(toolsFolder, "unpack-"));
  try {
    const archivePath = join(unpacked, "archive.tar.gz");
    await writeFile(archivePath, archive);
    execFileSync("tar", ["-xzf", archivePath, "-C", unpacked, PROGRAM]);
    await chmod(join(unpacked, PROGRAM), 0o755);
    await rename(join(unpacked, PROGRAM), program);
  } finally {
    await rm(unpacked, { recursive: true, force: true });
  }
  return "installed";
}

if (import.meta.main) {
  const result = await installGitleaks({
    ...RELEASE,
    toolsFolder: fileURLToPath(new URL("../.tools", import.meta.url)),
    platform: `${process.platform}-${process.arch}`,
  });
  console.log(`gitleaks ${RELEASE.version}: ${result}`);
}
