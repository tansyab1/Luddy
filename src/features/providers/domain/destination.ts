/**
 * Where text goes with these settings, in words (FR-20, ux-spec §6.3 with RS-05). The screens show
 * what comes out of here and never write such a line themselves.
 */
import { destination as text } from "@/shared/i18n/en/destination";
import { providers } from "@/shared/i18n/en/providers";
import type { Destination, PublicState, SearchingService } from "@/shared/messaging/contracts";
import type { ProviderType, SearchServiceId } from "@/shared/messaging/errors";
import type { JobDestination } from "@/shared/messaging/jobs";
import { allowedAddress, isLoopback } from "@/shared/net/address-rules";

type SearchSource = PublicState["search"]["source"];

/** Who gets the search queries. Null: nobody. */
export function searchedBy(
  source: SearchSource,
  provider: ProviderType | null,
): SearchingService | null {
  if (source === "none") return null;
  return source === "native" ? provider : source;
}

/** What Ollama's list says about a model. `unknown`: it is not in the list, or there is none. */
export type ModelFact = JobDestination["modelFact"];

export type DestinationInput = Readonly<{
  provider: ProviderType | null;
  model: string;
  baseUrl: string;
  searchSource: SearchSource;
  /** Used for Ollama only. */
  modelFact: ModelFact;
  build: Readonly<{
    providers: readonly ProviderType[];
    /** From the descriptions of the search services in this build. */
    searchServices: readonly Readonly<{ id: SearchServiceId; label: string }>[];
  }>;
}>;

/** DL8 of the UX specification is not used (RS-05). */
type LineKey =
  "DL1" | "DL2" | "DL3" | "DL4" | "DL5" | "DL6" | "DL7" | "DL9" | "DL10" | "DL11" | "DL12";
export type LineIcon = "cloud" | "device" | "unset";
export type ShownLine = Readonly<{ text: string; icons: readonly LineIcon[] }>;

type Lines = Readonly<{ draft: ShownLine; research: ShownLine }>;
export type ReadyLine = Lines &
  Readonly<{
    key: LineKey;
    isReady: true;
    /** Changes with everything that the user can see here, and with the exact endpoint. */
    destinationId: string;
    providerLabel: string;
    model: string;
    /** The search that will really be used, with the name of the service that gets the queries. */
    search: Readonly<{
      source: SearchSource;
      service: SearchingService | null;
      label: string | null;
    }>;
  }>;
export type UnsetLine = Lines &
  Readonly<{ key: "DL13"; isReady: false; missing: "provider" | "model" }>;
export type DestinationLine = ReadyLine | UnsetLine;

const { names } = providers;

export const hasOwnSearch = (provider: ProviderType): boolean =>
  provider === "openai" || provider === "anthropic";

// The search part
type Search = Readonly<{ kind: "native" } | { kind: "service"; label: string } | { kind: "none" }>;

/** A choice that this build or this provider does not have counts as none (AC-030d). */
function searchOf(provider: ProviderType, { searchSource, build }: DestinationInput): Search {
  if (searchSource === "native" && hasOwnSearch(provider)) return { kind: "native" };
  const service = build.searchServices.find(({ id }) => id === searchSource);
  return service ? { kind: "service", label: service.label } : { kind: "none" };
}

const endingOf = (search: Search) =>
  search.kind === "service" ? text.searchGoesTo({ service: search.label }) : text.claimsOnly;

// The lines
type Setup = Readonly<{ provider: ProviderType; model: string; address: URL; search: Search }>;
type Line = Lines & Readonly<{ key: LineKey }>;

const cloudLine = (key: LineKey, draft: string, research: string): Line => ({
  key,
  draft: { text: draft, icons: ["cloud"] },
  research: { text: research, icons: ["cloud"] },
});
const withEnding = (key: LineKey, draft: string, search: Search) =>
  cloudLine(key, draft, `${draft} ${endingOf(search)}`);
const byService = (search: Search, withService: LineKey, without: LineKey) =>
  search.kind === "service" ? withService : without;

function fixedLine({ provider, model, search }: Setup): Line {
  const place = names[provider];
  const draft = text.sendsTo({ place, model });
  return search.kind === "native"
    ? cloudLine("DL1", draft, text.sendsWithSearch({ place, model }))
    : withEnding(byService(search, "DL2", "DL3"), draft, search);
}

const unconfirmedLine = (place: string, { model, search }: Setup) =>
  withEnding("DL12", `${text.sendsTo({ place, model })} ${text.cannotConfirm}`, search);

function customLine(setup: Setup): Line {
  const { model, address, search } = setup;
  const place = address.host;
  // A server on this computer may pass the text on, and Luddy cannot see that.
  if (isLoopback(address)) return unconfirmedLine(place, setup);
  return withEnding(byService(search, "DL7", "DL6"), text.sendsTo({ place, model }), search);
}

function deviceLine({ model, search }: Setup): Line {
  const draft = text.staysOnDevice({ model });
  const onDevice = { text: draft, icons: ["device"] } as const;
  if (search.kind !== "service") {
    const research = { text: `${draft} ${endingOf(search)}`, icons: ["device"] } as const;
    return { key: "DL4", draft: onDevice, research };
  }
  const research = text.runsOnDevice({ model, service: search.label });
  return {
    key: "DL5",
    draft: onDevice,
    research: { text: research, icons: ["device", "cloud"] },
  };
}

function ollamaLine(setup: Setup, fact: ModelFact): Line {
  const { model, address, search } = setup;
  if (!isLoopback(address)) {
    const place = text.ollamaElsewhere({ host: address.host });
    return withEnding("DL11", text.sendsTo({ place, model }), search);
  }
  if (fact === "cloud") {
    return withEnding(byService(search, "DL10", "DL9"), text.ollamaCloud({ model }), search);
  }
  return fact === "local" ? deviceLine(setup) : unconfirmedLine(names.ollama, setup);
}

function lineOf(setup: Setup, fact: ModelFact): Line {
  if (setup.provider === "ollama") return ollamaLine(setup, fact);
  return setup.provider === "compatible" ? customLine(setup) : fixedLine(setup);
}

function unsetLine(missing: UnsetLine["missing"], words: string): UnsetLine {
  const shown = { text: words, icons: ["unset"] } as const;
  return { key: "DL13", isReady: false, missing, draft: shown, research: shown };
}

/** A hash, because page scripts get the ID and must not learn the address of an endpoint. */
async function idOf(parts: readonly string[]): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(parts));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** It waits only for the hash. The same input always gives the same line. */
export async function describeDestination(input: DestinationInput): Promise<DestinationLine> {
  const { provider, model, baseUrl, modelFact, build } = input;
  const address = allowedAddress(baseUrl);
  if (!provider || !address || !build.providers.includes(provider)) {
    return unsetLine("provider", text.noProvider);
  }
  if (model === "") return unsetLine("model", text.noModel({ provider: names[provider] }));

  const search = searchOf(provider, input);
  const line = lineOf({ provider, model, address, search }, modelFact);
  const source = search.kind === "none" ? "none" : input.searchSource;
  const ownLabel = search.kind === "native" ? names[provider] : null;
  return {
    ...line,
    isReady: true,
    // The key is part of it: a model that turns out to run in the cloud is another destination.
    destinationId: await idOf([line.key, provider, model, address.href, source]),
    providerLabel: provider === "compatible" ? address.host : names[provider],
    model,
    search: {
      source,
      service: searchedBy(source, provider),
      label: search.kind === "service" ? search.label : ownLabel,
    },
  };
}

/** What the worker tells the screens. Null: nothing can be sent. */
export function publicDestination(line: DestinationLine): Destination | null {
  if (!line.isReady) return null;
  const { key, destinationId, providerLabel, model, draft, research } = line;
  const placeIcon = draft.icons.includes("device") ? "device" : "cloud";
  return {
    destinationId,
    providerLabel,
    model,
    draftText: draft.text,
    researchText: research.text,
    icon: key === "DL12" ? "unknown" : placeIcon,
  };
}

// Ollama's list
/** The fields of `GET /api/tags` that matter here. */
export type ListedModel = Readonly<{ name: string; remoteHost?: string; remoteModel?: string }>;

/** Ollama reads the tag without looking at capital letters. */
const hasCloudTag = (name: string) => /:(?:.*-)?cloud$/i.test(name);

/** `list` is null if Ollama did not answer. Only a model that is listed without any sign is local. */
export function ollamaModelFact(model: string, list: readonly ListedModel[] | null): ModelFact {
  if (hasCloudTag(model)) return "cloud";
  const listed = list?.filter(({ name }) => name === model) ?? [];
  if (listed.length === 0) return "unknown";
  return listed.some(({ remoteHost, remoteModel }) => remoteHost || remoteModel)
    ? "cloud"
    : "local";
}
