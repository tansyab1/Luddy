import type { FunctionComponent } from "react";
import { common } from "@/shared/i18n/en/common";
import type { ProviderType } from "@/shared/messaging/errors";
import { PageTitle } from "@/shared/ui/page-layout";

type ProviderSettingsProps = Readonly<{
  /** The provider that the address names. Its settings are open. */
  provider?: ProviderType | undefined;
}>;

/** ST1. Its own task fills it. */
export const ProviderSettings: FunctionComponent<ProviderSettingsProps> = () => (
  <PageTitle>{common.app.titles.providers}</PageTitle>
);
