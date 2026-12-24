/** The test of a search service's key as a job (AC-029a). It asks for the usage, never for a search. */
import type { CallContext } from "@/features/providers/domain/provider";
import type { SearchServiceId } from "@/shared/messaging/errors";
import type { JobHandlers } from "@/shared/messaging/jobs";
import type { SearchAdapter } from "../infrastructure/search-services";
import { notAvailable } from "./ask-model";

type Options = Readonly<{
  services: ReadonlyMap<SearchServiceId, Pick<SearchAdapter, "test">>;
  /** `revision` names the entered key that was lent last. Null: the saved one, or none. */
  keyForTest: (
    service: SearchServiceId,
  ) => Readonly<{ withKey: CallContext["withKey"]; revision: () => string | null }>;
  recordTest: (service: SearchServiceId, revision: string | null) => Promise<void>;
}>;

export const createServiceTest =
  ({ services, keyForTest, recordTest }: Options): NonNullable<JobHandlers["test"]> =>
  async ({ request: { target } }, { report, send, store }) => {
    const [id, service] = [...services].find(([one]) => one === target) ?? [];
    if (!id || !service) throw notAvailable();
    report({ type: "progress", step: "testing" });
    const { withKey, revision } = keyForTest(id);
    await send((signal) => service.test({ signal, withKey }));
    await store(() => recordTest(id, revision()));
    return { kind: "test", target };
  };
