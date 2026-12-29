import { beforeEach, describe, expect, it, vi } from "vitest";

/** The list is made when the module loads, so each build needs a fresh copy of it. */
async function servicesOf(build: { HAS_TAVILY: boolean }) {
  vi.doMock("@/shared/config/build-parts", () => build);
  return (await import("./search-service")).SERVICE_DESCRIPTIONS;
}

beforeEach(() => void vi.resetModules());

describe("the search services that the screens know (R-030)", () => {
  it("a build without a service describes none", async () => {
    expect(await servicesOf({ HAS_TAVILY: false })).toEqual([]);
  });

  it("a build with a service describes where its queries go", async () => {
    expect(await servicesOf({ HAS_TAVILY: true })).toMatchObject([
      { id: "tavily", origin: "https://api.tavily.com" },
    ]);
  });
});
