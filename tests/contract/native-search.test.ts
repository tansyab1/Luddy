/** The search tools of OpenAI and Anthropic as sources of evidence (R-014, NR-110). */
import { expect, it } from "vitest";
import type { ProviderDeps } from "@/features/providers/infrastructure/provider-call";
import { createNativeSearch } from "@/features/research/infrastructure/native-search";
import { describeSearch, QUERY } from "./search-suite";

const sourceOf = (provider: "openai" | "anthropic") => (deps: ProviderDeps) => {
  const source = createNativeSearch(deps).get(provider);
  if (!source) throw new Error(`${provider} has no search`);
  return source;
};
/** The claim is data. Beside it there are only words from Luddy's own files. */
const checkText = (instructions: unknown, input: unknown) => {
  expect(JSON.parse(input as string)).toEqual({ claim: QUERY.claim });
  expect(instructions).not.toContain(QUERY.claim);
  expect(instructions).not.toMatch(/voice|expertise|sample/i);
};

describeSearch({
  service: "openai",
  create: sourceOf("openai"),
  origin: "https://api.openai.com",
  errors: ["E1", "E2", "E3", "E6", "E7", "E14"],
  hasDates: false,
  checkBody: ({ instructions, input, ...others }) => {
    checkText(instructions, input);
    expect(others).toEqual({
      model: "made-up-model",
      store: false,
      stream: true,
      tools: [{ type: "web_search" }],
      tool_choice: "required",
      max_tool_calls: 2,
      include: ["web_search_call.action.sources"],
    });
  },
});

describeSearch({
  service: "anthropic",
  create: sourceOf("anthropic"),
  origin: "https://api.anthropic.com",
  errors: ["E1", "E2", "E3", "E6", "E7", "E8", "E14"],
  hasDates: true,
  checkBody: ({ system, messages, ...others }) => {
    const [message, ...more] = messages as { role: string; content: string }[];
    checkText(system, message?.content);
    expect([message?.role, ...more]).toEqual(["user"]);
    expect(others).toEqual({
      model: "made-up-model",
      max_tokens: expect.any(Number) as number,
      stream: true,
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 2 }],
    });
  },
});

it("only the two providers with a search of their own are in the list", () => {
  const deps = {} as ProviderDeps;

  expect([...createNativeSearch(deps).keys()]).toEqual(["openai", "anthropic"]);
});
