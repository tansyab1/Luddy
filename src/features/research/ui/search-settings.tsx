import { type Ref, useEffect, useId, useRef, useState } from "react";
import type { Settings } from "@/features/providers/ui/provider-rows";
import { common } from "@/shared/i18n/en/common";
import { providerSettings } from "@/shared/i18n/en/provider-settings";
import { search as text } from "@/shared/i18n/en/search";
import { ask } from "@/shared/messaging/client";
import { goToConsentIfMissing } from "@/shared/messaging/setup-navigation";
import { useWorkerData } from "@/shared/messaging/use-state";
import { Alert } from "@/shared/ui/alert";
import { AlertDialog } from "@/shared/ui/alert-dialog";
import { PageTitle } from "@/shared/ui/page-layout";
import { RadioGroup } from "@/shared/ui/radio-group";
import { StateLoading, StateUnreadable } from "@/shared/ui/state-notice";
import { TextLink } from "@/shared/ui/text-link";
import { SERVICE_DESCRIPTIONS, type ServiceDescription } from "../domain/search-service";
import { optionsFor, pricesFor, type SearchSource, sourceInUse } from "./search-options";
import { ServiceKey } from "./service-key";

const keyOf = (secrets: Settings["searchSecrets"], { id }: ServiceDescription) =>
  secrets.find((one) => one.id === `search:${id}`) ?? null;

/** What the user chose. A service waits here until its key has passed a test. */
function useSource(settings: Settings) {
  const inUse = sourceInUse(settings, SERVICE_DESCRIPTIONS);
  const [waiting, setWaiting] = useState<SearchSource | null>(null);
  const [outcome, setOutcome] = useState<"saved" | "failed" | null>(null);
  // Its test has worked, or the user chose it in another window.
  if (waiting === inUse) setWaiting(null);

  const set = async (source: SearchSource) => {
    const answer = await ask("settings.set-search-source", { source });
    if (!answer.ok) goToConsentIfMissing(answer.error);
    setOutcome(answer.ok ? "saved" : "failed");
  };
  const choose = (value: string) => {
    const source = value as SearchSource;
    const service = SERVICE_DESCRIPTIONS.find(({ id }) => id === source);
    const hasKey = service && keyOf(settings.searchSecrets, service)?.status === "ok";
    setOutcome(null);
    setWaiting(service && !hasKey ? source : null);
    if (source !== inUse && (!service || hasKey)) void set(source);
  };
  return { inUse, shown: waiting ?? inUse, outcome, choose, reset: () => setWaiting(null) };
}

/** The question before a key goes, and where the focus goes with it. */
function useRemoval(onRemoved: () => void) {
  const [service, setService] = useState<ServiceDescription | null>(null);
  const [status, setStatus] = useState<"idle" | "busy" | "failed">("idle");
  const close = () => {
    setService(null);
    setStatus("idle");
  };
  const confirm = async () => {
    if (!service) return;
    setStatus("busy");
    const answer = await ask("secret.delete", { id: `search:${service.id}` });
    if (!answer.ok) {
      goToConsentIfMissing(answer.error);
      setStatus("failed");
      return;
    }
    close();
    onRemoved();
  };
  const dialog = (isInUse: boolean) => (
    <AlertDialog
      open={service !== null}
      title={text.removal.title({ service: service?.label ?? "" })}
      confirmLabel={text.removal.confirm({ service: service?.label ?? "" })}
      onConfirm={() => void confirm()}
      onCancel={close}
      isBusy={status === "busy"}
      error={status === "failed" && providerSettings.removal.failed}
    >
      {isInUse ? text.removal.body : text.removal.bodyUnused}
    </AlertDialog>
  );
  return { ask: setService, dialog };
}

/** After a removal the source falls back, so the choice takes the focus from the button that went. */
function useChoiceFocus(settings: Settings) {
  const groupRef = useRef<HTMLDivElement>(null);
  const isWanted = useRef(false);
  useEffect(() => {
    if (!isWanted.current || document.activeElement !== document.body) return;
    isWanted.current = false;
    groupRef.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
  }, [settings]);
  return {
    groupRef,
    wantFocus: () => {
      isWanted.current = true;
    },
  };
}

type ChoiceProps = Readonly<{
  settings: Settings;
  source: ReturnType<typeof useSource>;
  groupRef: Ref<HTMLDivElement>;
}>;

const SourceChoice = ({ settings: { activeProvider }, source, groupRef }: ChoiceProps) => {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-lg font-semibold">
        {text.inUse}
      </h2>
      {source.inUse === "none" && <p>{text.empty}</p>}
      <RadioGroup
        ref={groupRef}
        aria-labelledby={id}
        variant="choice"
        options={optionsFor(activeProvider, SERVICE_DESCRIPTIONS)}
        value={source.shown}
        onValueChange={source.choose}
      />
      <p role="status" className="text-sm empty:sr-only">
        {source.outcome === "saved" && common.saved}
      </p>
      {source.outcome === "failed" && <Alert variant="danger">{providerSettings.notChanged}</Alert>}
      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {pricesFor(activeProvider, SERVICE_DESCRIPTIONS).map(({ service, href }) => (
          <li key={href}>
            <TextLink href={href} isExternal>
              {text.pricing({ service })}
            </TextLink>
          </li>
        ))}
      </ul>
    </section>
  );
};

function Source({ settings }: { settings: Settings }) {
  const { searchSecrets, triedSearchSecrets } = settings;
  const source = useSource(settings);
  const { inUse, shown, reset } = source;
  const { groupRef, wantFocus } = useChoiceFocus(settings);
  const removal = useRemoval(() => {
    reset();
    wantFocus();
  });
  const service = SERVICE_DESCRIPTIONS.find((one) => one.id === shown);
  return (
    <div className="flex flex-col gap-10">
      <SourceChoice {...{ settings, source, groupRef }} />
      {service && (
        <ServiceKey
          key={service.id}
          service={service}
          saved={keyOf(searchSecrets, service)}
          tried={keyOf(triedSearchSecrets, service)}
          isWaiting={inUse !== shown && inUse !== "none"}
          onRemove={() => removal.ask(service)}
        />
      )}
      {removal.dialog(inUse === shown)}
    </div>
  );
}

/** ST2: where Research finds its sources, and the key of a search service. */
export function SearchSettings() {
  const stored = useWorkerData("settings.get", {});
  // An answer that fails later must not take away a form with the user's work in it.
  const last = stored.status === "error" ? stored.last : null;
  const settings = stored.status === "ready" ? stored.data : last;
  return (
    <>
      <PageTitle>{common.app.titles.search}</PageTitle>
      {stored.status === "loading" && <StateLoading />}
      {stored.status === "error" && (
        <div className="mb-8">
          <StateUnreadable onTryAgain={stored.askAgain} />
        </div>
      )}
      {settings && <Source settings={settings} />}
    </>
  );
}
