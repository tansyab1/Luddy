import { research as text } from "@/shared/i18n/en/research";
import { parseAddress } from "@/shared/lib/address";
import type { Source } from "@/shared/messaging/contracts";
import { TextLink } from "@/shared/ui/text-link";

const dates = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

/** Only an address on the web becomes a link. The worker has checked it, and this checks again. */
function webAddress(url: string): URL | null {
  const address = parseAddress(url);
  return address && ["https:", "http:"].includes(address.protocol) ? address : null;
}

/** The title is foreign text and may name another site, so the real host stands beside it. */
const SourceItem = ({ source: { title, url, date } }: { source: Source }) => {
  const address = webAddress(url);
  return (
    <li className="flex flex-col">
      {address ? (
        <TextLink href={address.href} isExternal isForeign>
          {title}
        </TextLink>
      ) : (
        <bdi dir="auto" className="wrap-anywhere">
          {title}
        </bdi>
      )}
      <p className="flex flex-wrap gap-x-2 text-sm text-muted-foreground">
        {address && (
          <bdi dir="ltr" className="min-w-0 wrap-anywhere">
            {address.host}
          </bdi>
        )}
        {date ? (
          <time dateTime={date} className="tabular-nums">
            {dates.format(new Date(date))}
          </time>
        ) : (
          <span>{text.noDate}</span>
        )}
      </p>
    </li>
  );
};

/** Every source, always open (FR-12). */
export const SourceList = ({ title, sources }: { title: string; sources: readonly Source[] }) => (
  <div>
    <p className="text-sm font-medium">{title}</p>
    <ol className="mt-1 flex flex-col gap-2">
      {sources.map((source) => (
        <SourceItem key={source.sourceId} source={source} />
      ))}
    </ol>
  </div>
);
