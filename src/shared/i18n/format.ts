/**
 * Dates and numbers in the browser's language and region. A locale is passed only by tests, or
 * where a text needs another one.
 */
const FULL_DATE = { day: "numeric", month: "long", year: "numeric" } as const;
const DAY_WITHOUT_TIME = /^\d{4}-\d{2}-\d{2}$/;

/** "12 March 2026". A day without a time is not moved by the time zone. */
export function formatFullDate(isoDate: string, locale?: string): string {
  const timeZone = DAY_WITHOUT_TIME.test(isoDate) ? "UTC" : undefined;
  return new Intl.DateTimeFormat(locale, { ...FULL_DATE, timeZone }).format(new Date(isoDate));
}

export function formatDateTime(isoMoment: string, locale?: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, {
    ...FULL_DATE,
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(isoMoment));
}

export const formatNumber = (value: number, locale?: string): string =>
  new Intl.NumberFormat(locale).format(value);

/** "1 claim", "5 claims". The words are English, so the plural rule is English as well. */
export function countOf(
  count: number,
  words: Readonly<{ one: string; other: string }>,
  locale?: string,
): string {
  const word = new Intl.PluralRules("en").select(count) === "one" ? words.one : words.other;
  return `${formatNumber(count, locale)} ${word}`;
}
