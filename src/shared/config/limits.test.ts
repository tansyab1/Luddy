import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as limits from "./limits";

const architecture = readFileSync(
  new URL("../../../docs/architecture/architecture.md", import.meta.url),
  "utf8",
);

/** The numbers in the value column of one limit table row (architecture §7.2, §7.4). */
function documented(item: string): number[] {
  const line = architecture.split("\n").find((text) => text.startsWith(`| ${item} |`));
  const value = line?.split("|")[2] ?? "";
  return [...value.matchAll(/\d[\d,]*/g)].map(([text]) => Number(text.replaceAll(",", "")));
}

const seconds = (milliseconds: number): number => milliseconds / 1000;

describe("limits", () => {
  it.each([
    ["Heartbeat on an open job port", [seconds(limits.HEARTBEAT_INTERVAL_MS)]],
    ["Draft or adjust, cloud", [seconds(limits.DRAFT_TIMEOUT_CLOUD_MS)]],
    ["Draft or adjust, loopback", [seconds(limits.DRAFT_TIMEOUT_LOOPBACK_MS)]],
    ["Each provider or search call in research", [seconds(limits.RESEARCH_CALL_TIMEOUT_MS)]],
    ["Whole research job", [seconds(limits.RESEARCH_JOB_TIMEOUT_MS)]],
    [
      "Connection test",
      [seconds(limits.TEST_TIMEOUT_CLOUD_MS), seconds(limits.TEST_TIMEOUT_LOOPBACK_MS)],
    ],
    ["Post text plus comments sent", [limits.SENT_TEXT_MAX_CHARS]],
    ["One comment; number of comments", [limits.COMMENT_MAX_CHARS, limits.COMMENTS_MAX_COUNT]],
    [
      "Selected or pasted text accepted",
      [limits.PASTED_TEXT_MAX_CHARS, limits.SENT_TEXT_MAX_CHARS],
    ],
    ["Draft", [limits.DRAFT_MAX_CHARS]],
    ["Writing sample", [limits.WRITING_SAMPLE_MAX_CHARS, limits.WRITING_SAMPLES_MAX_COUNT]],
    [
      "Expertise; phrases to avoid",
      [limits.EXPERTISE_MAX_CHARS, limits.AVOID_PHRASES_MAX_COUNT, limits.AVOID_PHRASE_MAX_CHARS],
    ],
    [
      "Claims; sources per claim; search query",
      [limits.CLAIMS_MAX_COUNT, limits.SOURCES_PER_CLAIM_MAX_COUNT, limits.SEARCH_QUERY_MAX_CHARS],
    ],
    ["Provider response body", [limits.PROVIDER_RESPONSE_MAX_BYTES / 1_000_000]],
  ])("equals the architecture for: %s", (item, values) => {
    expect(values).toEqual(documented(item));
  });

  it("equals the architecture for jobs, message rule 6", () => {
    const words = ["", "one", "two"];
    const { JOBS_PER_TAB_MAX_COUNT, JOBS_TOTAL_MAX_COUNT, PAGE_JOBS_PER_MINUTE_MAX_COUNT } = limits;

    expect(architecture).toContain(
      `At most ${words[JOBS_PER_TAB_MAX_COUNT]} job per tab and ${words[JOBS_TOTAL_MAX_COUNT]} in total.`,
    );
    expect(architecture).toContain(`limited to ${PAGE_JOBS_PER_MINUTE_MAX_COUNT} a minute`);
  });

  it("equals the architecture for what is kept", () => {
    const { DIAGNOSTICS_MAX_COUNT, USAGE_RETENTION_DAYS, WORKSPACES_MAX_COUNT } = limits;

    expect(architecture).toContain(`Usage counts older than ${USAGE_RETENTION_DAYS} days`);
    expect(architecture).toContain(`at most ${WORKSPACES_MAX_COUNT}, oldest removed first`);
    expect(architecture).toContain(`| \`Diagnostics\` | last ${DIAGNOSTICS_MAX_COUNT}:`);
  });

  it("equals the architecture for the text budget of local models", () => {
    const { ANSWER_RESERVE_TOKENS, BYTES_PER_TOKEN_ESTIMATE, LOCAL_CONTEXT_TOKENS } = limits;

    expect(architecture).toContain(
      `context size - ${ANSWER_RESERVE_TOKENS.toLocaleString("en")} for the answer`,
    );
    expect(architecture).toContain(`UTF-8 bytes divided by ${BYTES_PER_TOKEN_ESTIMATE}`);
    expect(architecture).toContain(`Luddy assumes ${LOCAL_CONTEXT_TOKENS.toLocaleString("en")}`);
  });
});
