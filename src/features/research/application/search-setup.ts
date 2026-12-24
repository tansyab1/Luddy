/**
 * Choosing where Research searches (R-029). As with providers, a key is only tried at first: it
 * replaces the saved one, and its service becomes the source, after a test that worked.
 */
import { inSetupTurn } from "@/features/providers/application/in-turn";
import { hasOwnSearch, searchedBy } from "@/features/providers/domain/destination";
import type {
  PublicState,
  RequestFrom,
  SearchingService,
  SecretId,
} from "@/shared/messaging/contracts";
import { AppFailure, type SearchServiceId } from "@/shared/messaging/errors";
import type { WorkerServices } from "@/shared/messaging/gate";
import type { Settings } from "@/shared/storage/records";
import { SERVICE_DESCRIPTIONS } from "../domain/search-service";

type Services = Pick<WorkerServices, "state" | "vault">;
type KeyFields = Omit<RequestFrom<"app", "secret.set">, "v" | "type">;
type SearchSource = PublicState["search"]["source"];

const refusal = (reason: string) => new AppFailure({ code: "E9", reason });
const secretId = (service: SearchServiceId) => `search:${service}` as const;

/** Undefined: a key of something else, or of a service that this build does not have. */
const serviceOf = (id: SecretId) => SERVICE_DESCRIPTIONS.find((one) => id === secretId(one.id));

/** Another source needs its own first-search notice, also if the user comes back later (R-014). */
const withSource = (settings: Settings, searchSource: SearchSource): Settings =>
  settings.searchSource === searchSource
    ? settings
    : { ...settings, searchSource, searchNoticeAcceptedFor: null };

const sourcePart = ({ state, vault }: Services) => ({
  setSource: (source: SearchSource): Promise<void> =>
    inSetupTurn(async () => {
      if (source !== "native" && source !== "none") {
        const secret =
          serviceOf(secretId(source)) && (await vault.describeSecret(secretId(source)));
        if (secret?.status !== "ok") throw refusal("key_missing");
      }
      await state.changeSettings((now) => {
        const hasNative = now.activeProvider !== null && hasOwnSearch(now.activeProvider);
        if (source === "native" && !hasNative) throw refusal("not_available");
        return withSource(now, source);
      });
    }),

  /** `service`: the one that the user read about. If it is not in use any more, nothing is accepted. */
  acceptNotice: (service: SearchingService): Promise<void> =>
    state.changeSettings((now) => {
      if (searchedBy(now.searchSource, now.activeProvider) !== service) {
        throw new AppFailure({ code: "policy", reason: "destination_changed" });
      }
      return { ...now, searchNoticeAcceptedFor: service };
    }),
});

export const createSearchSetup = ({ state, vault }: Services) => ({
  ...sourcePart({ state, vault }),

  /** For the next test. The key is bound to the service's own address, whatever a screen says. */
  saveKey: ({ id, value, keyMode, baseUrl }: KeyFields): Promise<{ last4: string }> =>
    inSetupTurn(async () => {
      const service = serviceOf(id);
      if (!service) throw refusal("not_available");
      const { origin } = service;
      if (baseUrl !== undefined && baseUrl !== origin) throw refusal("address_changed");
      await vault.trial.putSecret(id, { value, origin, keyMode });
      return { last4: (await vault.trial.describeSecret(id))?.last4 ?? "" };
    }),

  /** The key goes first: if the rest fails, a search without a key sends nothing. */
  deleteKey: (id: SecretId): Promise<void> =>
    inSetupTurn(async () => {
      await vault.deleteSecret(id);
      await state.changeSettings((now) =>
        id === `search:${now.searchSource}` ? withSource(now, "none") : now,
      );
    }),

  /** After a test that worked. `revision` names the entered key; null: the saved one was used. */
  recordTest: async (service: SearchServiceId, revision: string | null): Promise<void> => {
    const { origin } = serviceOf(secretId(service)) ?? {};
    if (!origin) throw refusal("not_available");
    const change = state.settingsChange((now) => withSource(now, service));
    const isKept = await inSetupTurn(() =>
      vault.keepTrial(secretId(service), { origin, revision }, change),
    );
    if (!isKept) throw refusal("trial_changed");
  },
});
