/** AC-030c: a build without Gemini holds neither its adapter nor its address. */
import { beforeAll, expect, it } from "vitest";
import { BUILD_LIMIT_MS, bundleWorker } from "../../../../tests/setup/worker-bundle";

const SIGNS = [
  "generativelanguage",
  "googleapis",
  "x-goog-api-key",
  "v1beta",
  "system_instruction",
  "interaction.completed",
];

let withGemini: string;
let withoutGemini: string;

beforeAll(async () => {
  withGemini = await bundleWorker("features/providers/worker.ts", {});
  withoutGemini = await bundleWorker("features/providers/worker.ts", { LUDDY_GEMINI: "off" });
}, BUILD_LIMIT_MS);

it("a build with Gemini holds all of its signs, so the search below can find them", () => {
  expect(SIGNS.filter((sign) => !withGemini.includes(sign))).toEqual([]);
});

it("a build without Gemini holds none of them, but still the other adapters", () => {
  expect(SIGNS.filter((sign) => withoutGemini.includes(sign))).toEqual([]);
  expect(withoutGemini).toContain("api.anthropic.com");
});
