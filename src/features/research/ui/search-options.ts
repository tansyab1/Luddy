/** The options of ST2. What is said about a service comes from its description (AC-030e). */
import { hasOwnSearch } from "@/features/providers/domain/destination";
import { providers } from "@/shared/i18n/en/providers";
import { search as text } from "@/shared/i18n/en/search";
import type { PublicState } from "@/shared/messaging/contracts";
import type { ProviderType } from "@/shared/messaging/errors";
import type { ServiceDescription } from "../domain/search-service";

export type SearchSource = PublicState["search"]["source"];

const OWN_PRICING: Partial<Record<ProviderType, string>> = {
  openai: "https://developers.openai.com/api/docs/pricing",
  anthropic: "https://platform.claude.com/docs/en/about-claude/pricing",
};

/** A choice that this build or this provider does not have counts as none (AC-030d). */
export function sourceInUse(
  { searchSource, activeProvider }: SearchSettingsInUse,
  services: readonly ServiceDescription[],
): SearchSource {
  if (searchSource === "native") {
    return activeProvider && hasOwnSearch(activeProvider) ? "native" : "none";
  }
  return services.some(({ id }) => id === searchSource) ? searchSource : "none";
}
type SearchSettingsInUse = Readonly<{
  searchSource: SearchSource;
  activeProvider: ProviderType | null;
}>;

export function optionsFor(provider: ProviderType | null, services: readonly ServiceDescription[]) {
  const own = provider && hasOwnSearch(provider) ? providers.names[provider] : null;
  return [
    {
      value: "native",
      title: text.options.native,
      description: own ? text.goesTo({ service: own }) : text.noOwnSearch,
      isDisabled: own === null,
    },
    ...services.map(({ id, label, dataNotice }) => ({
      value: id,
      title: text.options.service({ service: label }),
      description: `${text.goesTo({ service: label })} ${dataNotice}`,
    })),
    { value: "none", title: text.options.none, description: text.sendsNothing },
  ];
}

/** The pages with the prices of everything that can be chosen now. */
export function pricesFor(
  provider: ProviderType | null,
  services: readonly ServiceDescription[],
): readonly Readonly<{ service: string; href: string }>[] {
  const own = provider && OWN_PRICING[provider];
  return [
    ...(own ? [{ service: providers.names[provider], href: own }] : []),
    ...services.map(({ label, pricingUrl }) => ({ service: label, href: pricingUrl })),
  ];
}
