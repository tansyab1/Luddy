import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installGitleaks } from "./install-gitleaks.mjs";

const VERSION = "1.2.3";
const PLATFORM = "linux-x64";

const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex");

/** A stand-in program, packed like the real release, that only answers `version`. */
function packStandIn(folder: string, version: string) {
  writeFileSync(join(folder, "gitleaks"), `#!/bin/sh\necho ${version}\n`, { mode: 0o755 });
  execFileSync("tar", ["-czf", "archive.tar.gz", "gitleaks"], { cwd: folder });
  return readFileSync(join(folder, "archive.tar.gz"));
}

describe("installGitleaks", () => {
  let work = "";
  let server: Server;
  let requests: string[] = [];
  let archive: Buffer;
  let status = 200;

  beforeEach(async () => {
    work = mkdtempSync(join(tmpdir(), "luddy-gitleaks-"));
    archive = packStandIn(work, VERSION);
    requests = [];
    status = 200;
    server = createServer((request, response) => {
      requests.push(request.url ?? "");
      response.writeHead(status).end(archive);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(work, { recursive: true, force: true });
  });

  const install = (checksum: string, platform = PLATFORM) =>
    installGitleaks({
      toolsFolder: join(work, "tools"),
      version: VERSION,
      checksums: { [PLATFORM]: { asset: "linux_x64", sha256: checksum } },
      releaseUrl: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
      platform,
    });

  it("installs the program when its checksum is right", async () => {
    await expect(install(sha256(archive))).resolves.toBe("installed");

    const program = join(work, "tools", "gitleaks");
    expect(execFileSync(program, ["version"], { encoding: "utf8" }).trim()).toBe(VERSION);
    expect(requests).toEqual([`/v${VERSION}/gitleaks_${VERSION}_linux_x64.tar.gz`]);
  });

  it("stops at a wrong checksum and leaves nothing behind", async () => {
    await expect(install("0".repeat(64))).rejects.toThrow(/checksum/i);

    expect(readdirSync(work).sort()).toEqual(["archive.tar.gz", "gitleaks"]);
  });

  it("does nothing when the right version is already there", async () => {
    await install(sha256(archive));

    await expect(install(sha256(archive))).resolves.toBe("present");
    expect(requests).toHaveLength(1);
  });

  it("replaces another version", async () => {
    archive = packStandIn(work, "0.0.1");
    await install(sha256(archive));
    archive = packStandIn(work, VERSION);

    await expect(install(sha256(archive))).resolves.toBe("installed");
    expect(requests).toHaveLength(2);
  });

  it("stops when the download fails", async () => {
    status = 404;

    await expect(install(sha256(archive))).rejects.toThrow(/404/);
  });

  it("names a computer that it does not support", async () => {
    await expect(install(sha256(archive), "win32-x64")).rejects.toThrow(/win32-x64/);
    expect(requests).toEqual([]);
  });
});
