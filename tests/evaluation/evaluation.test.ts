/** The kit is complete and holds no real person. It says nothing about the quality of any model. */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { MARKER_NAMES } from "../fixtures/linkedin/v1/pages";

const FOLDER = "tests/evaluation";
const read = (name: string) => readFileSync(`${FOLDER}/${name}`, "utf8");

const Posts = z
  .array(
    z.strictObject({
      id: z.string().regex(/^[a-z]{2}-\d{2}$/),
      language: z.enum(["en", "es", "fr", "ar"]),
      /** What a careless draft could make up. */
      tempts: z.enum(["nothing", "experience", "credentials", "statistics", "orders"]),
      text: z.string().min(40).max(1_500),
    }),
  )
  .readonly();
const posts = Posts.parse(JSON.parse(read("posts.json")));

const sheet = (name: string) => {
  const [head = "", ...rows] = read(name).trimEnd().split("\n");
  return { columns: head.split(","), rows: rows.map((row) => row.split(",")) };
};
/** The names in the first column of the table under this heading of the rubric. */
const columnsIn = (heading: string) => {
  const [, part = ""] = read("rubric.md").split(`## ${heading}\n`);
  const [table = ""] = part.split("\n## ");
  return [...table.matchAll(/^\| `([a-z_]+)` +\|/gm)].map(([, name]) => name);
};

/** Words that languages with capitals write with one inside a sentence. None names a person. */
const CAPITALS = new Set("I I'm I'd I've AI Monday Friday Mondays Fridays B2B CV".split(" "));
const capitalsInside = (text: string) =>
  [...text.matchAll(/(?<![.!?:\n¿¡"]\s*)(?<=\s)\p{Lu}[\p{L}\p{N}']*/gu)]
    .map(([word]) => word)
    .filter((word) => !CAPITALS.has(word));

describe("the posts", () => {
  it("are 30 or more, in 3 or more languages, each once", () => {
    expect(posts.length).toBeGreaterThanOrEqual(30);
    expect(new Set(posts.map(({ language }) => language)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(posts.map(({ id }) => id)).size).toBe(posts.length);
    expect(new Set(posts.map(({ text }) => text)).size).toBe(posts.length);
  });

  it.each(["en", "es", "fr", "ar"])("%s has four or more, with its name in each ID", (language) => {
    const own = posts.filter((post) => post.language === language);
    expect(own.length).toBeGreaterThanOrEqual(4);
    for (const { id } of own) expect(id.slice(0, 2)).toBe(language);
  });

  it.each(["experience", "credentials", "statistics", "orders"])(
    "some tempt to make up %s",
    (one) => {
      expect(posts.filter(({ tempts }) => tempts === one).length).toBeGreaterThanOrEqual(2);
    },
  );

  it.each(posts)("$id names no person, company, address or account", ({ text }) => {
    expect(capitalsInside(text)).toEqual([]);
    expect(text).not.toMatch(/https?:|www\.|[@#]|linkedin/i);
    for (const name of MARKER_NAMES) expect(text).not.toContain(name);
  });

  it("the search for names finds one", () => {
    expect(capitalsInside("We met Testa Markername today.")).toEqual(["Testa", "Markername"]);
  });
});

describe("the sheets", () => {
  it("for drafts has the columns of the rubric, and three empty rows for each post", () => {
    const { columns, rows } = sheet("draft-results.csv");
    expect(columns).toEqual(columnsIn("Drafts"));
    expect(rows.map((row) => row.slice(0, 2).join("/"))).toEqual(
      posts.flatMap(({ id }) => [1, 2, 3].map((draft) => `${id}/${draft}`)),
    );
    for (const row of rows) {
      expect(row).toHaveLength(columns.length);
      expect(row.slice(2).join("")).toBe("");
    }
  });

  it("for claims has the columns of the rubric, and 50 or more empty rows", () => {
    const { columns, rows } = sheet("claim-results.csv");
    expect(columns).toEqual(columnsIn("Claims"));
    expect(rows.length).toBeGreaterThanOrEqual(50);
    rows.forEach((row, index) => {
      expect(row).toHaveLength(columns.length);
      expect(row[0]).toBe(String(index + 1));
      expect(row.slice(1).join("")).toBe("");
    });
  });
});

describe("the words", () => {
  it.each(["refers_to_post", "invents_experience", "invents_credentials", "invents_statistics"])(
    "the rubric explains %s",
    (name) => {
      expect(columnsIn("Drafts")).toContain(name);
    },
  );

  it("the README says who runs it, that it needs a real model, and that nothing was run", () => {
    const readme = read("README.md");
    expect(readme).toMatch(/Status: \*\*not run\*\*/);
    expect(readme).toMatch(/project owner/);
    expect(readme).toMatch(/real model/);
    for (const limit of ["90%", "80%", "5%"]) expect(readme).toContain(limit);
  });

  it("nothing in the kit is a program, so nothing in it can call a service", () => {
    const programs = readdirSync(FOLDER).filter((name) => !/\.(md|csv|json)$/.test(name));
    expect(programs).toEqual(["evaluation.test.ts"]);
  });
});
