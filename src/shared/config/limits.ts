/**
 * Every fixed limit of architecture §6, §7.1, §7.2 (time) and §7.4 (size). `limits.test.ts` compares them
 * with the architecture document.
 */

// Time
export const HEARTBEAT_INTERVAL_MS = 20_000;
export const DRAFT_TIMEOUT_CLOUD_MS = 60_000;
export const DRAFT_TIMEOUT_LOOPBACK_MS = 120_000;
export const RESEARCH_CALL_TIMEOUT_MS = 120_000;
export const RESEARCH_JOB_TIMEOUT_MS = 240_000;
export const TEST_TIMEOUT_CLOUD_MS = 60_000;
export const TEST_TIMEOUT_LOOPBACK_MS = 120_000;

// Text that is read or sent
export const PASTED_TEXT_MAX_CHARS = 50_000;
export const SENT_TEXT_MAX_CHARS = 12_000;
export const COMMENT_MAX_CHARS = 1_500;
export const COMMENTS_MAX_COUNT = 20;
/** Assumed to be LinkedIn's own limit for a comment. */
export const DRAFT_MAX_CHARS = 1_250;

// Voice
export const WRITING_SAMPLE_MAX_CHARS = 2_000;
export const WRITING_SAMPLES_MAX_COUNT = 3;
export const EXPERTISE_MAX_CHARS = 500;
export const AVOID_PHRASES_MAX_COUNT = 20;
export const AVOID_PHRASE_MAX_CHARS = 80;

// Research
export const CLAIMS_MAX_COUNT = 5;
export const SOURCES_PER_CLAIM_MAX_COUNT = 5;
export const SEARCH_QUERY_MAX_CHARS = 200;

export const PROVIDER_RESPONSE_MAX_BYTES = 2_000_000;

// Text budget of models on this device
export const LOCAL_CONTEXT_TOKENS = 8_192;
export const ANSWER_RESERVE_TOKENS = 2_048;
/** An estimate, not a count: tokens = UTF-8 bytes / 3. */
export const BYTES_PER_TOKEN_ESTIMATE = 3;

// Jobs, message rule 6 of architecture §7.1
export const JOBS_PER_TAB_MAX_COUNT = 1;
export const JOBS_TOTAL_MAX_COUNT = 2;
export const PAGE_JOBS_PER_MINUTE_MAX_COUNT = 10;

// What is kept, architecture §6
export const WORKSPACES_MAX_COUNT = 20;
export const DIAGNOSTICS_MAX_COUNT = 50;
export const USAGE_RETENTION_DAYS = 90;

/**
 * For each question to a server on this computer about itself: is it Ollama (RS-01), and where does
 * a model run (FR-20).
 */
export const LOCAL_CHECK_TIMEOUT_MS = 2_000;
