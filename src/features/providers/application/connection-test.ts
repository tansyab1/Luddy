/** The connection test as a job (architecture §7.2). OB3 and ST1 start it, for one provider. */
import { AppFailure, type ProviderType } from "@/shared/messaging/errors";
import type { JobHandlers } from "@/shared/messaging/jobs";
import type { ProviderConfig } from "@/shared/storage/records";
import type { CallContext, ModelProvider } from "../domain/provider";

type Options = Readonly<{
  providers: ReadonlyMap<ProviderType, ModelProvider>;
  withKeyOf: (provider: ProviderType) => CallContext["withKey"];
  recordTest: (provider: ProviderType, jsonMode: ProviderConfig["jsonMode"]) => Promise<void>;
}>;

export const createConnectionTest =
  ({ providers, withKeyOf, recordTest }: Options): NonNullable<JobHandlers["test"]> =>
  async ({ request: { target } }, { report, send, store }) => {
    const found = [...providers].find(([type]) => type === target);
    if (!found) throw new AppFailure({ code: "E9", reason: "not_available" });
    const [type, provider] = found;
    report({ type: "progress", step: "testing" });
    await send((signal, { model, baseUrl }) =>
      provider.test({ model, baseUrl, signal, withKey: withKeyOf(type) }),
    );
    await store(() => recordTest(type, provider.capabilities.jsonMode));
    return { kind: "test", target };
  };
