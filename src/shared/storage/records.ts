/**
 * The records of the store `state` (architecture §6). Their fields come from the message contract, so
 * what a screen may send and what is stored cannot differ.
 *
 * A later version may only add fields, each with `.default(…)`. Then an older record gets the default,
 * and the previous release, which ignores fields it does not know, can still read a newer record.
 */
import { z } from "zod";
import { MESSAGES } from "@/shared/messaging/contracts";
import { providerType } from "@/shared/messaging/errors";

export const SCHEMA_VERSION = 1;

const { mode } = MESSAGES["mode.set"].requests.app.shape;
const { source: searchSource } = MESSAGES["settings.set-search-source"].requests.app.shape;
const { service: acceptedFor } = MESSAGES["settings.accept-search-notice"].requests.panel.shape;
const { model, baseUrl } = MESSAGES["settings.save-provider"].requests.app.shape;
const { activatedWithin24h, consent, installedAt, usage } = MESSAGES["data.list"].response.shape;
const moment = installedAt.unwrap();

export const settingsRecord = z.object({
  /** Null: the user has not chosen yet. */
  mode: mode.nullable(),
  activeProvider: providerType.nullable(),
  searchSource,
  /**
   * Whose first-search notice the user has accepted: a provider's own search, or a search service. A
   * value that names nobody, as an older version wrote it, counts as none, so the notice comes again.
   */
  searchNoticeAcceptedFor: acceptedFor.nullable().catch(null),
});

export const providerRecord = z.object({
  type: providerType,
  model,
  baseUrl,
  /** How the provider returns structured data. Null until a connection test has found it. */
  jsonMode: z.enum(["schema", "object", "prompt"]).nullable(),
  lastTestedAt: moment.nullable(),
});

export const consentRecord = z.object(consent.unwrap().shape);
export const activationRecord = z.object({
  installedAt,
  activatedWithin24h,
  /** A flag that the user has deleted stays unset, also while the install time is still there. */
  isFlagDeleted: z.boolean().default(false),
});
export const usageRecord = z.object(usage.element.shape);

export type Settings = z.infer<typeof settingsRecord>;
export type ProviderConfig = z.infer<typeof providerRecord>;
export type Consent = z.infer<typeof consentRecord>;
export type Activation = z.infer<typeof activationRecord>;
export type UsageRecord = z.infer<typeof usageRecord>;

/** An unreadable record is reported and never replaced by a guess. */
export type ReadResult<T> =
  | Readonly<{ status: "ok"; value: T }>
  | Readonly<{ status: "missing" }>
  | Readonly<{ status: "unreadable" }>;

const envelope = z.object({ schemaVersion: z.int().min(1) });

export function parseRecord<Schema extends z.ZodType>(
  schema: Schema,
  stored: unknown,
): ReadResult<z.infer<Schema>> {
  if (stored === undefined) return { status: "missing" };
  const { success, data } = schema.safeParse(stored);
  const isReadable = success && envelope.safeParse(stored).success;
  return isReadable ? { status: "ok", value: data } : { status: "unreadable" };
}

/** Checks a value before it is stored, so that Luddy can always read what it wrote. */
export const toRecord = <Schema extends z.ZodObject>(schema: Schema, value: z.input<Schema>) => ({
  schemaVersion: SCHEMA_VERSION,
  ...schema.parse(value),
});
