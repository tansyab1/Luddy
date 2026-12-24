/** What Luddy needs from a provider (architecture §7.3). Each provider has one adapter for it. */
import { z } from "zod";
import type { ProviderType } from "@/shared/messaging/errors";
import type { JobDestination } from "@/shared/messaging/jobs";
import { providerFailure } from "./errors";

/** The shape of an answer, for providers that can be told it. */
export type AnswerFormat = Readonly<{ name: string; schema: Readonly<Record<string, unknown>> }>;

export type GenerateRequest = Readonly<{
  /** Luddy's own rules. */
  instructions: string;
  /** Data, including text that somebody else wrote. */
  input: string;
  answer: AnswerFormat;
}>;

/**
 * A whole answer. One that was cut off or declined is an error, so nobody can forget to look at the
 * stop reason. The text is not checked yet: use `readAnswer`.
 */
export type GenerateResult = Readonly<{ text: string; stopReason: "complete" }>;

export type JsonMode = NonNullable<JobDestination["jsonMode"]>;
export type ModelInfo = Readonly<{ name: string; runs: "local" | "cloud" }>;
/** Only a provider that lists its models has any. */
export type TestResult = Readonly<{ models?: readonly ModelInfo[] }>;

export type CallContext = Readonly<{
  model: string;
  /** From the settings. Providers with a fixed address do not use it. */
  baseUrl: string;
  signal: AbortSignal;
  /** Lends the key for one request to `origin`. It fails if the key was saved for another one. */
  withKey: <T>(origin: string, work: (key: string) => Promise<T>) => Promise<T>;
}> &
  Pick<JobDestination, "modelFact" | "jsonMode">;

/** For a request to the place that the runner has confirmed. Nothing is read from settings again. */
export const contextFor = (
  { model, baseUrl, modelFact, jsonMode }: JobDestination,
  signal: AbortSignal,
  withKey: CallContext["withKey"],
): CallContext => ({ model, baseUrl, modelFact, jsonMode, signal, withKey });

export type ModelProvider = Readonly<{
  capabilities: Readonly<{ nativeSearch: boolean; jsonMode: JsonMode }>;
  /**
   * For a provider that differs from server to server: what the connection test tries, best first.
   * Without it there is one way, and `capabilities` names it.
   */
  jsonModesToTry?: readonly [JsonMode, ...JsonMode[]];
  /** Sends one request, never a second one. Fails with an `AppFailure` that holds no foreign text. */
  generate: (request: GenerateRequest, context: CallContext) => Promise<GenerateResult>;
  /** One short request that shows that key, model and answer format work. */
  test: (context: CallContext) => Promise<TestResult>;
  listModels?: (context: CallContext) => Promise<readonly ModelInfo[]>;
}>;

/** One Zod schema both tells the provider what to write and checks what came back. */
export function answerFormat(name: string, schema: z.ZodType): AnswerFormat {
  const fields = Object.entries(z.toJSONSchema(schema)).filter(([field]) => field !== "$schema");
  return { name, schema: Object.fromEntries(fields) };
}

function parseJson(text: string): Readonly<{ value: unknown }> | null {
  try {
    return { value: JSON.parse(text) };
  } catch {
    // The error quotes the text.
    return null;
  }
}

/** The answer as data, or E9. Nothing of a wrong answer is passed on. */
export function readAnswer<T>(provider: ProviderType, text: string, schema: z.ZodType<T>): T {
  const json = parseJson(text);
  if (!json) throw providerFailure(provider, { code: "E9", reason: "not_json" });
  const checked = schema.safeParse(json.value);
  if (!checked.success) throw providerFailure(provider, { code: "E9", reason: "wrong_shape" });
  return checked.data;
}
