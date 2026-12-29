import { type ReactNode, useEffect, useRef, useState } from "react";
import { DisclosureStep } from "@/features/consent/ui/disclosure-step";
import { ModeSettings } from "@/features/mode/ui/mode-settings";
import { ModeStep } from "@/features/mode/ui/mode-step";
import { DataSettings } from "@/features/privacy-data/ui/data-settings";
import { ConnectProvider } from "@/features/providers/ui/connect-provider";
import { ProviderSettings } from "@/features/providers/ui/provider-settings";
import { SearchSettings } from "@/features/research/ui/search-settings";
import { FinishSetup } from "@/features/voice/ui/finish-setup";
import { VoiceSettings } from "@/features/voice/ui/voice-settings";
import { PRIVACY_POLICY_HREF } from "@/shared/config/privacy-policy";
import {
  hrefOf,
  isStep,
  readRoute,
  type Route,
  type RouteName,
  SETTINGS_ROUTES,
} from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { hasUnsavedWork } from "@/shared/lib/leave-guard";
import { AlertDialog } from "@/shared/ui/alert-dialog";
import { PageLayout } from "@/shared/ui/page-layout";
import { SettingsNav } from "@/shared/ui/settings-nav";
import { Start } from "./start";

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

/**
 * The page to show. The address changes before anybody can ask, also with Back, so a page with
 * changes that are not saved stays until the user has answered.
 */
function useAddress() {
  const [shown, setShown] = useState(() => window.location.hash);
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => {
    const follow = () => {
      const { hash } = window.location;
      const mustAsk = hash !== shown && hasUnsavedWork();
      setNext(mustAsk ? hash : null);
      if (!mustAsk) setShown(hash);
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [shown]);
  const leave = () => {
    if (next !== null) setShown(next);
    setNext(null);
  };
  const stay = () => {
    setNext(null);
    window.location.replace(shown);
  };
  return { hash: shown, isAsking: next !== null, leave, stay };
}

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
  const { hash, isAsking, leave, stay } = useAddress();
  const route = readRoute(hash);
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
      privacyHref={PRIVACY_POLICY_HREF}
    >
      {route ? SCREENS[route.name](route) : <Start />}
      <AlertDialog
        open={isAsking}
        title={text.leave.title}
        confirmLabel={common.buttons.discardChanges}
        onConfirm={leave}
        onCancel={stay}
      >
        {text.leave.text}
      </AlertDialog>
    </PageLayout>
  );
}
