import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const parts = vi.hoisted(() => ({ hasInPage: false }));
vi.mock("@/shared/config/build-parts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  get HAS_IN_PAGE() {
    return parts.hasInPage;
  },
}));

/** The texts are chosen once, when the module is loaded, so that a build holds only its own. */
const pointsOf = async (hasInPage: boolean) => {
  parts.hasInPage = hasInPage;
  vi.resetModules();
  const { Disclosure } = await import("./disclosure");
  render(<Disclosure />);
  return within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((one) => one.querySelector("p")?.textContent);
};

beforeEach(() => vi.resetModules());

describe("what the disclosure says that Luddy reads (R-016, R-030)", () => {
  it("names only selected and pasted text in a build without in-page mode", async () => {
    const points = await pointsOf(false);

    expect(points).toHaveLength(5);
    expect(points[0]).toBe(
      "Luddy reads only the text you select or paste. It does not read in the background, private messages or profiles.",
    );
    expect(points[3]).toBe("Text you select or paste is sent as it is, including any names.");
    expect(points.join(" ")).not.toMatch(/on a post|page details|side-panel-only/);
  });

  it("also names the post in a build with in-page mode", async () => {
    const points = await pointsOf(true);

    expect(points).toHaveLength(5);
    expect(points[0]).toContain("When you open Luddy on a post, it reads that post");
    expect(points[3]).toContain("removes author and commenter names from the page details");
  });

  it("has a version of its own for each of the two texts, so that a consent counts for one only", async () => {
    const versionOf = async (hasInPage: boolean) => {
      parts.hasInPage = hasInPage;
      vi.resetModules();
      return (await import("@/shared/config/disclosure")).DISCLOSURE_VERSION;
    };
    expect(await versionOf(false)).not.toBe(await versionOf(true));
  });
});
