/** The connection test as a job (architecture §7.2). OB3 and ST1 start it, for one provider. */
import { AppFailure, type ProviderType } from "@/shared/messaging/errors";
import type { JobHandlers } from "@/shared/messaging/jobs";
import {
  type CallContext,
  contextFor,
  type JsonMode,
  type ModelProvider,
} from "../domain/provider";
import type { Tested } from "./manage";

type Options = Readonly<{
  providers: ReadonlyMap<ProviderType, ModelProvider>;
  /** `revision` names the entered key that was lent last. Null: the saved one, or none. */
  keyForTest: (
    provider: ProviderType,
  ) => Readonly<{ withKey: CallContext["withKey"]; revision: () => string | null }>;
  recordTest: (provider: ProviderType, tested: Tested) => Promise<void>;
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
  ({ providers, keyForTest, recordTest }: Options): NonNullable<JobHandlers["test"]> =>
  async ({ request: { target } }, { report, send, store }) => {
    const found = [...providers].find(([type]) => type === target);
    if (!found) throw new AppFailure({ code: "E9", reason: "not_available" });
    const [type, provider] = found;
    report({ type: "progress", step: "testing" });
    const { jsonModesToTry = [provider.capabilities.jsonMode] } = provider;
    const { withKey, revision } = keyForTest(type);
    const { mode: jsonMode, result } = await firstWorking(jsonModesToTry, (one) =>
      send(async (signal, to) => {
        const { model, baseUrl } = to;
        const answer = await provider.test(contextFor({ ...to, jsonMode: one }, signal, withKey));
        return { ...answer, sentTo: { model, baseUrl } };
      }),
    );
    const { models, sentTo } = result;
    await store(() => recordTest(type, { ...sentTo, jsonMode, keyRevision: revision() }));
    return { kind: "test", target, ...(models && { models: [...models] }) };
  };
