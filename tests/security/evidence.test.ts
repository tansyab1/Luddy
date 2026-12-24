/** The table of evidence for ASVS (NR-005) covers every chapter, and what it names is there. */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const THREAT_MODEL = readFileSync("docs/architecture/threat-model.md", "utf8");
const TABLE = readFileSync("docs/security/asvs-l2.md", "utf8");

type Row = Readonly<{ chapter: string; rest: string }>;
const rowsOf = (text: string): readonly Row[] =>
  [...text.matchAll(/^\| (V\d+) ([^\n]+)$/gm)].map(([, chapter = "", rest = ""]) => ({
    chapter,
    rest,
  }));
const chaptersOf = (rows: readonly Row[]) => [...new Set(rows.map(({ chapter }) => chapter))];
const filesOf = (text: string) =>
  [...text.matchAll(/`((?:src|tests|scripts|docs|\.github)\/[^`\s]+)`/g)].map(
    ([, path = ""]) => path,
  );

describe("docs/security/asvs-l2.md", () => {
  it("has each chapter of threat model §6", () => {
    const wanted = chaptersOf(rowsOf(THREAT_MODEL));

    expect(wanted).toHaveLength(17);
    expect(chaptersOf(rowsOf(TABLE))).toEqual(wanted);
  });

  it("names evidence for each chapter that applies, and a reason for the others", () => {
    for (const { chapter, rest } of rowsOf(TABLE)) {
      const isOut = rest.includes("| N/A |");
      expect(isOut || filesOf(rest).length > 0, chapter).toBe(true);
    }
  });

  it("names only files that exist", () => {
    const files = filesOf(TABLE);

    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((path) => !existsSync(path))).toEqual([]);
  });
});
