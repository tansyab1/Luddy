// @vitest-environment jsdom
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { STRUCTURE_ATTRIBUTES } from "@/features/in-page/infrastructure/linkedin/signals";
import { contentProblems } from "../tests/fixtures/linkedin/content-rule";
import { sanitize, saveFixture } from "./sanitize-fixture.mjs";

/** Made up. It has a marker wherever a saved page can hold something about a person. */
const SAVED = `<!DOCTYPE html>
<html lang="en" class="zqclass" data-member="zqmember">
<head><title>zqtitle</title><base href="https://zqbase.example/"><meta name="zqmeta" content="zqmeta">
<link rel="stylesheet" href="https://zqcss.example/a.css"><style>.a{background:url(zqstyle)}</style>
<script>window.zqscript = 1</script><script src="https://zqsrc.example/a.js"></script></head>
<body style="color:red" onload="zqonload()"><!-- zqcomment -->
<main id="zqid"><article role="article" data-urn="urn:li:activity:7001zqurn" aria-label="Post by zqlabel">
<a href="https://www.linkedin.com/in/zqperson?trk=zqtrack"><img src="https://zqimage.example/1.jpg" srcset="zqset 2x" alt="zqalt"><span>zqname</span></a>
<a href="/company/zqcompany/">zqcompanyname</a><a href="mailto:zq@zqmail.example">zq@zqmail.example</a><a href="javascript:zqjs()">x</a>
<div dir="rtl" hidden title="zqtip" lang="fr">zqtext <b>zqbold</b></div><div role="zqrole" dir="zqdir"></div>
<div role="group"><button type="button" aria-expanded="false" aria-label="Comment on zqlabel's post" onclick="zqclick()">zqbutton</button><button>Like</button></div>
<div data-urn="urn:li:comment:(activity:7001zqurn,8zq)" data-zqnumber77="1" data-artdeco-is-focused="zqvalue"></div>
<div data-urn="urn:li:activity:7001zqurn"></div><div data-id="zqplain"></div>
<form action="https://zqform.example/"><div role="textbox" contenteditable="true" data-placeholder="zqplaceholder"></div>
<input type="hidden" value="zqvalue" name="zqfield"><input type="email" value="zqvalue" name="commentText"><textarea placeholder="zqarea">zqarea</textarea></form>
<svg viewBox="0 0 1 1"><text>zqsvg</text><image href="zqsvgimage"></image></svg>
<iframe src="https://zqframe.example" srcdoc="zqsrcdoc"></iframe><noscript>zqnoscript</noscript>
<template><p>zqtemplate</p></template><object data="zqobject"></object><video poster="zqposter"><source src="zqvideo"></video>
<zq-element>zqcustom</zq-element></article></main>
<aside aria-label="Messaging zqpartner"><div role="log">zqmessage</div></aside></body></html>`;

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
const clean = sanitize(SAVED);
const page = parse(clean);

describe("what goes", () => {
  it("every marker: texts, names, addresses, images, code and values", () => {
    expect(SAVED.match(/zq/g)?.length).toBeGreaterThan(50);
    expect(clean.match(/.{0,30}zq.{0,30}/gi)).toBeNull();
  });

  it("numbers of posts, addresses and mail addresses", () => {
    expect(clean).not.toMatch(/7001|https?:|www\.|@|mailto|javascript/i);
  });

  it("every name of a data- attribute that the page adapter does not read", () => {
    const page = parse(
      sanitize(
        '<p data-jane-doe-acme="x" data-urn="urn:li:activity:1" data-ad-id="9" data-id="x">',
      ),
    );
    expect(page.querySelector("p")?.getAttributeNames().sort()).toEqual([
      ...["data-ad-id", "data-id", "data-urn"],
    ]);
  });

  it("elements that load, run or hide something", () => {
    const gone = "script,style,link,meta[name],base,iframe,object,noscript,template,source,title";
    expect(page.querySelectorAll(gone)).toHaveLength(0);
    expect(page.querySelectorAll("[src],[srcset],[alt],[style],[class],[id],[title]")).toHaveLength(
      0,
    );
  });

  it("text in a script that an outer element would hide from the parser", () => {
    expect(sanitize("<svg><style><a title='</style><p>zqtext</p>'></a></style></svg>")).not.toMatch(
      /zq/,
    );
  });
});

describe("what stays", () => {
  it("the structure and the roles", () => {
    expect(page.querySelector("main > article[role=article] > a > img")).not.toBeNull();
    expect(page.querySelector("article [role=group] > button + button")).not.toBeNull();
    expect(page.querySelector("form > [role=textbox][contenteditable=true]")).not.toBeNull();
    expect(page.querySelector("aside > [role=log]")).not.toBeNull();
    expect(page.querySelectorAll("article svg, article video, article textarea")).toHaveLength(3);
  });

  it("states and directions, but no made-up value of them", () => {
    expect(page.querySelector("button[type=button][aria-expanded=false]")).not.toBeNull();
    expect(page.querySelector("div[dir=rtl][hidden]")).not.toBeNull();
    expect(page.querySelectorAll("[dir]")).toHaveLength(1);
  });

  it("each `data-` name that the page adapter reads", () => {
    const read = STRUCTURE_ATTRIBUTES.filter((name) => name.startsWith("data-"));
    const names = read.map((name) => `${name}="x"`).join(" ");
    const kept = parse(sanitize(`<p ${names}>`))
      .querySelector("p")
      ?.getAttributeNames();
    expect(read.length).toBeGreaterThan(0);
    expect(kept).toEqual(read);
  });

  it("the kind of an address, with the same new number for the same thing", () => {
    const urns = [...page.querySelectorAll("[data-urn]")].map((one) =>
      one.getAttribute("data-urn"),
    );
    expect(urns).toEqual(["urn:li:activity:1", "urn:li:comment:2", "urn:li:activity:1"]);
  });

  it("where a link leads: to a person, to a company or elsewhere", () => {
    const links = [...page.querySelectorAll("a")].map((one) => one.getAttribute("href"));
    expect(links).toEqual(["/in/person/", "/company/company/", "#", "#"]);
  });

  it("of a label only the words that Luddy looks for", () => {
    expect(page.querySelector("button[aria-label=comment]")).not.toBeNull();
    expect(page.querySelector("aside[aria-label=messag]")).not.toBeNull();
    expect(page.querySelector("article[aria-label=label]")).not.toBeNull();
    expect(page.querySelectorAll("[name]")).toHaveLength(1);
    expect(page.querySelector("input[name=comment]")).not.toBeNull();
  });

  it("where text was, but not in a link to a person", () => {
    expect(page.querySelector("div[dir=rtl] > b")?.textContent).toBe("Text");
    expect(page.querySelector("a[href^='/in/']")?.textContent.trim()).toBe("");
  });
});

it("the result keeps to the content rule of the fixtures", () => {
  expect(contentProblems(SAVED, parse(SAVED)).length).toBeGreaterThan(5);
  expect(contentProblems(clean, page)).toEqual([]);
});

it("cleaning a clean page changes nothing", () => {
  expect(sanitize(clean)).toBe(clean);
});

describe("saving", () => {
  let base: string;
  let root: string;
  let saved: string;
  const save = (...args: string[]) => saveFixture({ root, args });
  const fixtures = () => join(root, "tests/fixtures/linkedin");

  beforeEach(() => {
    base = mkdtempSync(join(tmpdir(), "luddy-fixture-"));
    root = join(base, "project");
    saved = join(base, "saved.html");
    mkdirSync(join(root, "tests/fixtures/linkedin/v1"), { recursive: true });
    writeFileSync(saved, SAVED);
  });
  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  it("writes the clean page into the fixtures folder", () => {
    expect(save(saved, "v2/feed.html")).toBe(join(fixtures(), "v2/feed.html"));
    expect(readFileSync(join(fixtures(), "v2/feed.html"), "utf8")).toBe(clean);
  });

  it.each([
    "../feed.html",
    "v1/../../feed.html",
    "../linkedin-other/feed.html",
    "/tmp/luddy-never-written.html",
    ".",
    "",
  ])("refuses to write outside the fixtures folder: %j", (name) => {
    expect(() => save(saved, name)).toThrow(/fixtures folder/);
    expect(readdirSync(fixtures())).toEqual(["v1"]);
    expect(existsSync("/tmp/luddy-never-written.html")).toBe(false);
  });

  it("refuses a link that leads out of the fixtures folder", () => {
    const outside = join(base, "outside");
    mkdirSync(outside);
    symlinkSync(outside, join(fixtures(), "link"));
    expect(() => save(saved, "link/feed.html")).toThrow(/fixtures folder/);
    expect(() => save(saved, "link/new/feed.html")).toThrow(/fixtures folder/);
    expect(readdirSync(outside)).toEqual([]);
  });

  it("refuses a file that is there, and a link in its place", () => {
    save(saved, "feed.html");
    expect(() => save(saved, "feed.html")).toThrow(/exists/);
    symlinkSync(join(base, "elsewhere.html"), join(fixtures(), "link.html"));
    expect(() => save(saved, "link.html")).toThrow(/exists/);
    expect(existsSync(join(base, "elsewhere.html"))).toBe(false);
  });

  it("refuses another kind of file", () => {
    expect(() => save(saved, "feed.ts")).toThrow(/\.html/);
  });

  it("refuses a saved page inside the project, where it could be committed", () => {
    const inside = join(root, "saved.html");
    writeFileSync(inside, SAVED);
    expect(() => save(inside, "feed.html")).toThrow(/outside the project/);
  });

  it.each([[[]], [["a.html"]], [["a.html", "b.html", "c"]]])("explains its use: %j", (args) => {
    expect(() => save(...args)).toThrow(/^Usage: node scripts\/sanitize-fixture\.mjs/);
  });

  it("as a command, says in one line why it refuses", () => {
    const command = [resolve("scripts/sanitize-fixture.mjs"), saved, "../../escape.html"];
    const { status, stderr } = spawnSync(process.execPath, command, { encoding: "utf8" });
    expect(status).toBe(1);
    expect(stderr).toMatch(/^[^\n]*fixtures folder[^\n]*\n$/);
  });
});
