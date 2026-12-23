import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import { DisclosureStep } from "@/features/consent/ui/disclosure-step";
import { ModeSettings } from "@/features/mode/ui/mode-settings";
import { ModeStep } from "@/features/mode/ui/mode-step";
import { DataSettings } from "@/features/privacy-data/ui/data-settings";
import { ConnectProvider } from "@/features/providers/ui/connect-provider";
import { ProviderSettings } from "@/features/providers/ui/provider-settings";
import { SearchSettings } from "@/features/research/ui/search-settings";
import { FinishSetup } from "@/features/voice/ui/finish-setup";
import { VoiceSettings } from "@/features/voice/ui/voice-settings";
import { PRIVACY_POLICY_URL } from "@/shared/config/build-parts";
import {
  hrefOf,
  isStep,
  readRoute,
  type Route,
  type RouteName,
  SETTINGS_ROUTES,
} from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { PageLayout } from "@/shared/ui/page-layout";
import { SettingsNav } from "@/shared/ui/settings-nav";
import { Start } from "./start";

/** In the package. Used until the build names the real policy (RS-28). */
const PRIVACY_DRAFT = "/privacy-draft.html";

const text = common.app;

const SCREENS: Readonly<Record<RouteName, (route: Route) => ReactNode>> = {
  consent: () => <DisclosureStep />,
  mode: () => <ModeStep />,
  connect: () => <ConnectProvider />,
  finish: () => <FinishSetup />,
  providers: ({ provider }) => <ProviderSettings provider={provider} />,
  search: () => <SearchSettings />,
  voice: () => <VoiceSettings />,
  appearance: () => <ModeSettings />,
  data: () => <DataSettings />,
};

const onHashChange = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
const useHash = () => useSyncExternalStore(onHashChange, () => window.location.hash);

function titleOf(route: Route | null): string {
  if (!route) return common.productName;
  const title = text.titles[route.name];
  return isStep(route.name) ? text.setupTitle({ title }) : text.settingsTitle({ title });
}

/** Tells everybody that the page changed: the tab by its title, the user by the focus. */
function useAnnouncedRoute(route: Route | null) {
  const name = route?.name;
  const title = titleOf(route);
  const previous = useRef(name);
  useEffect(() => {
    document.title = title;
  }, [title]);
  useEffect(() => {
    // Opening the page is no move, and neither is going on from an unknown address.
    const hasMoved = previous.current !== undefined && previous.current !== name;
    previous.current = name;
    if (!hasMoved) return;
    window.scrollTo(0, 0);
    document.querySelector("h1")?.focus({ preventScroll: true });
  }, [name]);
}

/** Chrome may delete the data of an extension when the disk is full, unless it agrees to keep it. */
const useKeptData = () =>
  useEffect(() => {
    // A no changes nothing here: Luddy asks for consent again if its data is gone.
    navigator.storage.persist().catch(() => undefined);
  }, []);

export function App() {
  const route = readRoute(useHash());
  useAnnouncedRoute(route);
  useKeptData();

  const isSettings = route !== null && !isStep(route.name);
  const items = SETTINGS_ROUTES.map((name) => ({
    href: hrefOf(name),
    label: text.titles[name],
    isCurrent: name === route?.name,
  }));
  return (
    <PageLayout
      nav={isSettings && <SettingsNav items={items} />}
      disclosureHref={hrefOf(isSettings ? "data" : "consent")}
      privacyHref={PRIVACY_POLICY_URL || PRIVACY_DRAFT}
    >
      {route ? SCREENS[route.name](route) : <Start />}
    </PageLayout>
  );
}
