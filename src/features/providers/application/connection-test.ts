/** The connection test as a job (architecture §7.2). OB3 and ST1 start it, for one provider. */
import { AppFailure, type ProviderType } from "@/shared/messaging/errors";
import type { JobHandlers } from "@/shared/messaging/jobs";
import type { ProviderConfig } from "@/shared/storage/records";
import {
  type CallContext,
  contextFor,
  type JsonMode,
  type ModelProvider,
} from "../domain/provider";

type Options = Readonly<{
  providers: ReadonlyMap<ProviderType, ModelProvider>;
  withKeyOf: (provider: ProviderType) => CallContext["withKey"];
  recordTest: (provider: ProviderType, jsonMode: ProviderConfig["jsonMode"]) => Promise<void>;
}>;

/** The server refused the way of asking for JSON, or the model did not follow it. */
const FORMAT_PROBLEMS: ReadonlySet<string> = new Set([
  "unexpected_status",
  "not_json",
  "wrong_shape",
  "empty_answer",
]);
const isFormatProblem = (error: unknown) =>
  error instanceof AppFailure &&
  error.error.code === "E9" &&
  FORMAT_PROBLEMS.has(error.error.reason);

/** The first mode that works, best first. Each one is a request of its own (architecture §7.3). */
async function firstWorking<T>(
  [mode, ...others]: readonly [JsonMode, ...JsonMode[]],
  attempt: (mode: JsonMode) => Promise<T>,
): Promise<Readonly<{ mode: JsonMode; result: T }>> {
  try {
    return { mode, result: await attempt(mode) };
  } catch (error) {
    const [next, ...later] = others;
    if (!next || !isFormatProblem(error)) throw error;
    return firstWorking([next, ...later], attempt);
  }
}

export const createConnectionTest =
  ({ providers, withKeyOf, recordTest }: Options): NonNullable<JobHandlers["test"]> =>
  async ({ request: { target } }, { report, send, store }) => {
    const found = [...providers].find(([type]) => type === target);
    if (!found) throw new AppFailure({ code: "E9", reason: "not_available" });
    const [type, provider] = found;
    report({ type: "progress", step: "testing" });
    const { jsonModesToTry = [provider.capabilities.jsonMode] } = provider;
    const { mode, result } = await firstWorking(jsonModesToTry, (jsonMode) =>
      send((signal, to) => provider.test(contextFor({ ...to, jsonMode }, signal, withKeyOf(type)))),
    );
    const { models } = result;
    await store(() => recordTest(type, mode));
    return { kind: "test", target, ...(models && { models: [...models] }) };
  };
