import { useId } from "react";
import { common } from "@/shared/i18n/en/common";
import { providerSettings as text } from "@/shared/i18n/en/provider-settings";
import { iconsOf } from "@/shared/lib/destination-icons";
import type { ProviderType } from "@/shared/messaging/errors";
import { useWorkerData } from "@/shared/messaging/use-state";
import { Alert } from "@/shared/ui/alert";
import { DestinationLine } from "@/shared/ui/destination-line";
import { PageTitle } from "@/shared/ui/page-layout";
import { StateLoading, StateUnreadable } from "@/shared/ui/state-notice";
import { ProviderList } from "./provider-list";
import type { Settings } from "./provider-rows";

/** Where drafts and research go now. The same two sentences stand above the buttons that send. */
function InUse({ settings }: { settings: Settings }) {
  const id = useId();
  const state = useWorkerData("state.get", {});
  const destination = state.status === "ready" ? state.data.destination : null;
  const isUnused = settings.activeProvider === null && settings.providers.length > 0;
  if (!destination && !isUnused) return null;
  return (
    <section aria-labelledby={id} className="mb-10">
      <h2 id={id} className="mb-3 text-lg font-semibold">
        {text.inUse}
      </h2>
      {isUnused ? (
        <Alert variant="warning">{text.noneActive}</Alert>
      ) : (
        destination && (
          <dl className="flex flex-col gap-4 border-l border-primary pl-4">
            {(["drafts", "research"] as const).map((use) => {
              const words = use === "drafts" ? destination.draftText : destination.researchText;
              const line = { text: words, icons: iconsOf(destination.icon) };
              return (
                <div key={use}>
                  <dt className="mb-1 text-sm text-muted-foreground">{text[use]}</dt>
                  <dd>
                    <DestinationLine id={`${id}-${use}`} line={line} />
                  </dd>
                </div>
              );
            })}
          </dl>
        )
      )}
    </section>
  );
}

type ProviderSettingsProps = Readonly<{
  /** The provider that the address names. Its form is open. */
  provider?: ProviderType | undefined;
}>;

/** ST1: what is in use, every provider that is set up, and another one. */
export function ProviderSettings({ provider }: ProviderSettingsProps) {
  const stored = useWorkerData("settings.get", {});
  // An answer that fails later must not take away a form with the user's work in it.
  const settings = stored.status === "error" ? stored.last : null;
  const shown = stored.status === "ready" ? stored.data : settings;
  return (
    <>
      <PageTitle>{common.app.titles.providers}</PageTitle>
      {stored.status === "loading" && <StateLoading />}
      {stored.status === "error" && (
        <div className="mb-8">
          <StateUnreadable onTryAgain={stored.askAgain} />
        </div>
      )}
      {shown && <InUse settings={shown} />}
      {shown && <ProviderList key={provider} settings={shown} first={provider} />}
    </>
  );
}
