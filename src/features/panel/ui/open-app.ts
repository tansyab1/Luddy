import { hrefOf, type RouteName } from "@/shared/config/routes";

/** The setup and the settings are a page in a browser tab. Without a name it opens where it left off. */
export function openApp(name?: RouteName): void {
  const url = chrome.runtime.getURL(`/app.html${name ? hrefOf(name) : ""}`);
  void chrome.tabs.create({ url });
}
