/** R-030: a build without search services holds nothing of Tavily, also not its name. */
import { beforeAll, expect, it } from "vitest";
import { BUILD_LIMIT_MS, bundleWorker } from "../../../../tests/setup/worker-bundle";

const SIGNS = ["Tavily", "tavily.com", "search_depth", "include_answer", "published_date"];
const BUILDS = {
  "with the service": { LUDDY_SEARCH_SERVICES: "tavily" },
  "is told so": { LUDDY_SEARCH_SERVICES: "none" },
  "is told nothing": {},
  "is for the beta channel and is told nothing about it": {
    LUDDY_CHANNEL: "beta",
    LUDDY_PRIVACY_POLICY_URL: "https://example.org/privacy",
  },
} as const satisfies Record<string, Record<string, string>>;
type Name = keyof typeof BUILDS;

const codes = new Map<Name, string>();
const codeOf = (name: Name) => codes.get(name) ?? "";

beforeAll(async () => {
  for (const [name, env] of Object.entries(BUILDS)) {
    codes.set(name as Name, await bundleWorker("features/research/worker.ts", env));
  }
}, BUILD_LIMIT_MS);

it("a build with the service holds all of its signs, so the search below can find them", () => {
  expect(SIGNS.filter((sign) => !codeOf("with the service").includes(sign))).toEqual([]);
});

it.each([
  "is told so",
  "is told nothing",
  "is for the beta channel and is told nothing about it",
] as const)("a production build that %s holds none of them, but still native search", (name) => {
  expect(SIGNS.filter((sign) => codeOf(name).includes(sign))).toEqual([]);
  expect(codeOf(name)).toContain("web_search_20250305");
});
