import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installChrome } from "./install-browsers.mjs";

const VERSION = "116.0.5845.96";
const PLATFORM = "linux-x64";

describe("installChrome", () => {
  let folder: string;
  let server: Server;
  let origin: string;
  let archive: Buffer;
  let asked: string[];

  beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), "luddy-browsers-"));
    const source = join(folder, "source", "chrome-linux64");
    mkdirSync(source, { recursive: true });
    // Stands in for the browser. Like the real one it is a folder with a program that knows its version.
    writeFileSync(
      join(source, "chrome"),
      `#!/bin/sh\necho "Google Chrome for Testing ${VERSION} "\n`,
      {
        mode: 0o755,
      },
    );
    writeFileSync(join(source, "resources.pak"), "made-up");
    execFileSync("zip", ["-qr", join(folder, "archive.zip"), "chrome-linux64"], {
      cwd: join(folder, "source"),
    });
    archive = readFileSync(join(folder, "archive.zip"));
    asked = [];
    server = createServer((request, response) => {
      asked.push(request.url ?? "");
      if (!request.url?.endsWith(".zip")) return response.writeHead(404).end();
      return response.end(archive);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(folder, { recursive: true, force: true });
  });

  const target = () => join(folder, "tools", "chrome-116");
  const install = (changes: { size?: number; sha256?: string; platform?: string } = {}) =>
    installChrome({
      folder: target(),
      version: VERSION,
      releaseUrl: origin,
      platform: changes.platform ?? PLATFORM,
      archives: {
        [PLATFORM]: {
          path: "linux64/chrome-linux64.zip",
          program: "chrome-linux64/chrome",
          size: changes.size ?? archive.length,
          sha256: changes.sha256 ?? createHash("sha256").update(archive).digest("hex"),
        },
      },
    });

  it("installs the pinned browser with all its files", async () => {
    expect(await install()).toBe("installed");

    expect(asked).toEqual([`/${VERSION}/linux64/chrome-linux64.zip`]);
    const output = execFileSync(join(target(), "chrome-linux64/chrome"), { encoding: "utf8" });
    expect(output).toContain(VERSION);
    expect(existsSync(join(target(), "chrome-linux64/resources.pak"))).toBe(true);
    expect(readdirSync(join(folder, "tools"))).toEqual(["chrome-116"]);
  });

  it("downloads nothing when that version is there", async () => {
    await install();
    asked = [];

    expect(await install()).toBe("present");
    expect(asked).toEqual([]);
  });

  it("replaces a browser that does not work", async () => {
    mkdirSync(join(target(), "chrome-linux64"), { recursive: true });
    writeFileSync(join(target(), "chrome-linux64/chrome"), "broken", { mode: 0o755 });

    expect(await install()).toBe("installed");
    expect(await install()).toBe("present");
  });

  it.each([
    ["size", { size: 1 }, /size.*expected 1/i],
    ["checksum", { sha256: "0".repeat(64) }, /checksum.*expected 0{64}/i],
  ])("unpacks nothing from an archive with a wrong %s", async (_, changes, message) => {
    await expect(install(changes)).rejects.toThrow(message);

    expect(existsSync(target())).toBe(false);
  });

  it("says so when no archive is pinned for this computer", async () => {
    await expect(install({ platform: "win32-x64" })).rejects.toThrow(/win32-x64/);
    expect(asked).toEqual([]);
  });

  it("says so when the download fails", async () => {
    server.removeAllListeners("request").on("request", (_, response) => {
      response.writeHead(503).end();
    });

    await expect(install()).rejects.toThrow(/status 503/);
  });
});
