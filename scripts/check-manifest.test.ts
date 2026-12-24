import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import snapshot from "./manifest.snapshot.json" with { type: "json" };
import packageJson from "../package.json" with { type: "json" };
import { copyProject } from "../tests/setup/project-copy";
import { bundleProblems, manifestProblems } from "./check-manifest.mjs";

const BUILD_TIME_LIMIT_MS = 60_000;
const BUILD = `import { build } from "wxt"; await build({ mode: process.argv[1] });`;
const VERSION = packageJson.version;
const IN_PAGE_SCRIPTS = ["trigger.js", "card.js"];

const approved = {
  ...snapshot.manifest,
  version: VERSION,
  version_name: `${VERSION} (development build, not for release)`,
};
const e2eManifest = { ...approved, host_permissions: snapshot.e2eHostPermissions };

const problemsOf = (manifest: object, mode: "production" | "e2e" = "production") =>
  manifestProblems({ manifest, mode, snapshot, version: VERSION });

describe("manifest comparison", () => {
  it("accepts the approved manifest of both builds", () => {
    expect(problemsOf(approved)).toEqual([]);
    expect(problemsOf(e2eManifest, "e2e")).toEqual([]);
  });

  it.each([
    ["an extra permission", { permissions: [...snapshot.manifest.permissions, "tabs"] }],
    ["a missing permission", { permissions: snapshot.manifest.permissions.slice(1) }],
    ["a required host", { host_permissions: ["https://www.linkedin.com/*"] }],
    ["a wider optional host", { optional_host_permissions: ["<all_urls>"] }],
    ["a web-accessible resource", { web_accessible_resources: [{ resources: ["card.js"] }] }],
    ["a static content script", { content_scripts: [{ matches: ["https://*/*"], js: ["a.js"] }] }],
    ["an external connection", { externally_connectable: { matches: ["https://*.invalid/*"] } }],
    ["an older browser", { minimum_chrome_version: "115" }],
  ])("reports %s", (_name, change) => {
    const [field] = Object.keys(change);

    expect(problemsOf({ ...approved, ...change }).join("\n")).toContain(field);
  });

  it("reports a changed content security policy", () => {
    const loosened = snapshot.manifest.content_security_policy.extension_pages.replace(
      "script-src 'self'",
      "script-src 'self' 'unsafe-eval'",
    );
    const problems = problemsOf({
      ...approved,
      content_security_policy: { extension_pages: loosened },
    });

    expect(problems.join("\n")).toContain("content_security_policy.extension_pages");
  });

  it("reports a removed field", () => {
    const withoutPolicy = { ...approved, content_security_policy: undefined };

    expect(problemsOf(withoutPolicy).join("\n")).toContain("content_security_policy");
  });

  it("allows no other difference in the e2e build than its granted hosts", () => {
    expect(problemsOf(approved, "e2e").join("\n")).toContain("host_permissions");
    expect(problemsOf({ ...e2eManifest, permissions: ["storage"] }, "e2e").join("\n")).toContain(
      "permissions",
    );
    expect(problemsOf(e2eManifest).join("\n")).toContain("host_permissions");
  });

  it("compares the version with package.json, so that a release needs no new snapshot", () => {
    expect(problemsOf({ ...approved, version: "9.9.9" }).join("\n")).toContain("version");
    expect(problemsOf({ ...approved, version_name: "9.9.9" }).join("\n")).toContain("version_name");
  });
});

describe("bundle scan", () => {
  it.each([
    ["eval", "a.js", "eval('1')"],
    ["the Function constructor", "a.js", "const f=new Function('return 1')"],
    ["a remote import", "a.js", "import('https://cdn.invalid/x.js')"],
    ["a remote static import", "a.js", 'import{a}from"https://cdn.invalid/x.js"'],
    ["a remote worker script", "a.js", "importScripts('//cdn.invalid/x.js')"],
    ["a remote script element", "a.html", '<script async src="https://cdn.invalid/x.js"></script>'],
    ["an inline script", "a.html", "<script>go()</script>"],
  ])("reports %s", (_name, file, text) => {
    expect(bundleProblems([{ file, text }])).toHaveLength(1);
  });

  it("accepts packaged scripts and ordinary words", () => {
    const files = [
      { file: "a.js", text: "retrieval(1);const url='https://api.invalid/v1';import('./b.js')" },
      { file: "a.html", text: '<script type="module" src="/chunks/a.js"></script>' },
    ];

    expect(bundleProblems(files)).toEqual([]);
  });
});

describe("real builds", { timeout: BUILD_TIME_LIMIT_MS }, () => {
  let folder = "";
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), "luddy-build-"));
  });
  afterAll(() => rm(folder, { recursive: true, force: true }));

  /** In a process and a copy of its own: a build here would run this project's files a second time. */
  async function buildWith(name: string, mode: string, env: Record<string, string> = {}) {
    const project = join(folder, name);
    await mkdir(project);
    copyProject(project);
    const command = ["--input-type=module", "-e", BUILD, mode];
    await promisify(execFile)(process.execPath, command, {
      cwd: project,
      env: { ...process.env, ...env },
    });
    const outDir = join(project, ".output");
    const [target = ""] = await readdir(join(outDir, mode));
    const root = join(outDir, mode, target);
    return {
      files: await readdir(root, { recursive: true }),
      manifest: JSON.parse(await readFile(join(root, "manifest.json"), "utf8")) as object,
    };
  }

  it("production has the approved manifest and every entry point", async () => {
    const { files, manifest } = await buildWith("all", "production");

    expect(problemsOf(manifest)).toEqual([]);
    expect(files).toEqual(
      expect.arrayContaining(["background.js", "sidepanel.html", "app.html", ...IN_PAGE_SCRIPTS]),
    );
  });

  it("e2e differs only by granted hosts", async () => {
    const { manifest } = await buildWith("e2e", "e2e");

    expect(problemsOf(manifest, "e2e")).toEqual([]);
  });

  it("a build without in-page mode has no script for LinkedIn's page (RS-21)", async () => {
    const { files, manifest } = await buildWith("panel-only", "production", {
      LUDDY_IN_PAGE: "off",
    });

    expect(files.filter((file) => IN_PAGE_SCRIPTS.includes(file))).toEqual([]);
    expect(files).toEqual(expect.arrayContaining(["background.js", "sidepanel.html", "app.html"]));
    expect(problemsOf(manifest)).toEqual([]);
  });
});
