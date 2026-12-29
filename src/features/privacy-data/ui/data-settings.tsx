import { useId, useState } from "react";
import { useRowFocus } from "@/features/providers/ui/use-row-focus";
import { SERVICE_DESCRIPTIONS } from "@/features/research/domain/search-service";
import { UsageSummary } from "@/features/usage/ui/usage-summary";
import { voiceSummary } from "@/features/voice/domain/voice-values";
import { hrefOf } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { data as text } from "@/shared/i18n/en/data";
import type { StoredData } from "@/shared/messaging/contracts";
import { useWorkerData } from "@/shared/messaging/use-state";
import { DataRow } from "@/shared/ui/data-row";
import { PageTitle } from "@/shared/ui/page-layout";
import { Skeleton } from "@/shared/ui/skeleton";
import { StateUnreadable } from "@/shared/ui/state-notice";
import { TextLink } from "@/shared/ui/text-link";
import { AGREED_HEADING, AgreedSection } from "./agreed-section";
import { DeleteEverything } from "./delete-everything";
import { ItemValue } from "./item-values";
import { itemsOf, type StoredItem } from "./stored-items";
import { useDeletion } from "./use-deletion";

/** The last good answer stays, so that a failure for a moment does not empty the page. */
function useStored() {
  const answer = useWorkerData("data.list", {});
  const voice = useWorkerData("voice.get", {});
  const last = answer.status === "error" ? answer.last : null;
  const profile = voice.status === "ready" ? voice.data.voice : null;
  return {
    data: answer.status === "ready" ? answer.data : last,
    status: answer.status,
    askAgain: answer.askAgain,
    /** Refused without consent. Then the page says only that there is one. */
    voice: profile && voiceSummary(profile),
  };
}

/** Everything that can be stored, for as long as it is not known what is. */
const ALL_NAMES = [
  ...[text.names.keys, ...(SERVICE_DESCRIPTIONS.length > 0 ? [text.names.searchKey] : [])],
  ...[text.names.settings, text.names.voice, text.names.consent, text.names.usage],
  ...[text.names.activation, text.names.installTime],
];

const LoadingRows = () =>
  ALL_NAMES.map((name) => (
    <DataRow key={name} id={name} name={name} deletion={null}>
      <Skeleton className="w-48 max-w-full" />
    </DataRow>
  ));

type RowsProps = Readonly<{
  data: StoredData;
  items: readonly StoredItem[];
  deletion: ReturnType<typeof useDeletion>;
}>;

const ViewVoice = () => <TextLink href={hrefOf("voice")}>{text.buttons.view}</TextLink>;

const Rows = ({ data, items, deletion }: RowsProps) =>
  items.map((item) => (
    <DataRow
      key={item.id}
      id={item.id}
      name={item.name}
      reason={item.isStored ? item.reason : undefined}
      busy={deletion.isBusy(item) && text.deleting}
      action={item.id === "voice" && item.isStored && data.consent && <ViewVoice />}
      deletion={
        item.isStored
          ? {
              label: text.buttons.delete,
              name: text.buttons.deleteItem(item),
              onDelete: () => deletion.ask(item),
            }
          : null
      }
    >
      <ItemValue {...{ item, data }} />
    </DataRow>
  ));

const isStored = (item: StoredItem) => item.isStored;

/** ST5: see and delete everything that Luddy stores, and read again what was agreed to. */
export function DataSettings() {
  const id = useId();
  const { data, status, askAgain, voice } = useStored();
  const [news, setNews] = useState("");
  const { root, focusOn, forget } = useRowFocus(data);
  const items = data ? itemsOf(data, SERVICE_DESCRIPTIONS, voice) : [];
  const deletion = useDeletion({ items, afterLast: AGREED_HEADING, focusOn, announce: setNews });
  const onWithdrawn = () => {
    setNews(text.withdrawal.done);
    focusOn(AGREED_HEADING);
  };
  return (
    <div ref={root} onPointerDownCapture={forget} onKeyDownCapture={forget}>
      <PageTitle>{common.app.titles.data}</PageTitle>
      <p role="status" aria-live="polite" className="mb-6 text-sm empty:sr-only">
        {status === "loading" ? common.loading : news}
      </p>
      {status === "error" && (
        <div className="mb-8">
          <StateUnreadable isDataPage onTryAgain={askAgain} />
        </div>
      )}
      <div className="flex flex-col gap-16">
        {(data || status === "loading") && (
          <section aria-labelledby={id}>
            <h2 id={id} className="border-b border-border pb-3 text-lg font-semibold">
              {text.stored}
            </h2>
            <ul>
              {data ? <Rows {...{ data, items, deletion }} /> : <LoadingRows />}
              <DataRow id="not-stored" name={text.notStored.name} deletion={null}>
                <p>{text.notStored.text}</p>
              </DataRow>
            </ul>
          </section>
        )}
        {data && <UsageSummary data={data} />}
        <AgreedSection data={data} onWithdrawn={onWithdrawn} />
        <DeleteEverything
          names={data ? items.filter(isStored).map(({ name }) => name) : ALL_NAMES}
        />
      </div>
      {deletion.dialog}
    </div>
  );
}
