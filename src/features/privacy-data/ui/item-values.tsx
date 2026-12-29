import type { ReactNode } from "react";
import { SERVICE_DESCRIPTIONS } from "@/features/research/domain/search-service";
import { HAS_IN_PAGE } from "@/shared/config/build-parts";
import { data as text } from "@/shared/i18n/en/data";
import { inPage } from "@/shared/i18n/en/in-page";
import { mode as modeTexts } from "@/shared/i18n/en/mode";
import { providers as providerTexts } from "@/shared/i18n/en/providers";
import { search } from "@/shared/i18n/en/search";
import { formatNumber } from "@/shared/i18n/format";
import type { StoredData } from "@/shared/messaging/contracts";
import type { StoredItem } from "./stored-items";

type Settings = NonNullable<StoredData["settings"]>;

const Facts = ({ children }: { children: ReactNode }) => (
  <dl className="flex flex-col gap-1 text-sm">{children}</dl>
);
const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-wrap gap-x-2">
    <dt className="text-muted-foreground">{name}</dt>
    <dd className="min-w-0 tabular-nums wrap-anywhere">{children}</dd>
  </div>
);

function modeWords(mode: Settings["mode"]): string {
  if (mode === "side-panel") return modeTexts.sidePanel.title;
  return mode && HAS_IN_PAGE ? inPage.mode.title : text.settings.noMode;
}

function searchWords(source: Settings["searchSource"]): string {
  if (source === "native") return search.options.native;
  const service = SERVICE_DESCRIPTIONS.find(({ id }) => id === source);
  return service ? search.options.service({ service: service.label }) : search.options.none;
}

const providerWords = ({ provider, model, baseUrl }: Settings["providers"][number]) =>
  text.settings.provider({ provider: providerTexts.names[provider], model, address: baseUrl });

const SettingsValue = ({ settings }: { settings: Settings }) => {
  const { activeProvider, providers, triedProviders, mode, searchSource } = settings;
  const active = providers.find(({ provider }) => provider === activeProvider);
  const others = providers.filter((one) => one !== active);
  return (
    <Facts>
      <Fact name={text.settings.active}>
        {active ? providerWords(active) : text.settings.noneActive}
      </Fact>
      {others.map((one) => (
        <Fact key={one.provider} name={text.settings.other}>
          {providerWords(one)}
        </Fact>
      ))}
      {triedProviders.map((one) => (
        <Fact key={one.provider} name={text.settings.tried}>
          {providerWords(one)}
        </Fact>
      ))}
      <Fact name={text.settings.mode}>{modeWords(mode)}</Fact>
      <Fact name={text.settings.search}>{searchWords(searchSource)}</Fact>
    </Facts>
  );
};

const EVENTS = Object.keys(text.events) as (keyof typeof text.events)[];

/** One total for each event that has happened. The days and outcomes are for the usage summary. */
const UsageValue = ({ usage }: Pick<StoredData, "usage">) => (
  <Facts>
    {EVENTS.map((event) => {
      const counts = usage.filter((one) => one.event === event);
      const total = counts.reduce((sum, { count }) => sum + count, 0);
      return (
        total > 0 && (
          <Fact key={event} name={text.events[event]}>
            {formatNumber(total)}
          </Fact>
        )
      );
    })}
  </Facts>
);

/** What a row shows of its item. */
export function ItemValue({ item, data }: { item: StoredItem; data: StoredData }) {
  if (item.isStored && !item.isDamaged) {
    if (item.id === "settings" && data.settings) return <SettingsValue settings={data.settings} />;
    if (item.id === "usage") return <UsageValue usage={data.usage} />;
  }
  return item.lines.map((line) => (
    <p key={line} className={item.isDamaged ? "text-danger" : undefined}>
      {line}
    </p>
  ));
}
