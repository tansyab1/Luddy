/**
 * Messages of ux-spec §6.2, RS-02 and RS-16, with the name of their primary action. The page's card
 * cannot open Chrome's prompt or the settings by itself, so it has its own action (RS-23).
 */
import type { ErrorCode, PolicyReason } from "@/shared/messaging/errors";
import { common } from "./common";

const buttons = {
  allowAccess: "Allow access",
  checkKey: "Check key",
  chooseModel: "Choose a model",
  close: common.buttons.close,
  editDraft: "Edit draft",
  editInSidePanel: "Edit in side panel",
  editText: common.buttons.editText,
  openSettings: "Open settings",
  openSidePanel: "Open the side panel",
  reviewAndDecide: "Review and decide",
  showFix: "Show the fix",
  switchProvider: common.buttons.switchProvider,
  testAgain: "Test again",
  tryAgain: common.buttons.tryAgain,
} as const;

export type ErrorAction = keyof typeof buttons;

/** The names that a message puts in. All four are always given, so no caller can forget one. */
export type ErrorNames = Readonly<{
  provider: string;
  model: string;
  /** Host and port of an endpoint, as Chrome shows it. */
  host: string;
  address: string;
}>;

type RequestError = Readonly<{
  message: (names: ErrorNames) => string;
  /** `panel` also stands for the extension pages. `draft`: while one draft is being adjusted. */
  action: Readonly<{ panel: ErrorAction; page: ErrorAction; draft?: ErrorAction }>;
}>;

const everywhere = (action: ErrorAction) => ({ panel: action, page: action });

const requests = {
  E1: {
    message: ({ provider }) =>
      `${provider} did not accept your key. It may be mistyped, expired or removed.`,
    action: everywhere("checkKey"),
  },
  E2: {
    message: ({ provider, model }) =>
      `${provider} does not offer the model “${model}” to your account.`,
    action: everywhere("chooseModel"),
  },
  E3: {
    message: ({ provider }) =>
      `Your ${provider} account has reached its limit or has no credit left. Check it on ${provider}'s site.`,
    action: everywhere("switchProvider"),
  },
  E4: {
    message: ({ provider }) =>
      `${provider} took too long to answer. Nothing was changed. Trying again may cost money.`,
    action: everywhere("tryAgain"),
  },
  E5: {
    message: () => "This computer is offline. Your text is still here.",
    action: everywhere("tryAgain"),
  },
  E6: {
    message: ({ provider }) =>
      `${provider} is having problems. Try again later or switch provider.`,
    action: everywhere("switchProvider"),
  },
  E7: {
    message: ({ provider }) => `${provider} asks you to slow down. Wait a moment, then try again.`,
    action: everywhere("tryAgain"),
  },
  E8: {
    message: ({ provider }) =>
      `Your ${provider} organisation does not allow requests from a browser. Ask its administrator, or use another provider.`,
    action: everywhere("switchProvider"),
  },
  E9: {
    message: () => "The answer did not arrive in a usable form, so Luddy is not showing it.",
    action: everywhere("tryAgain"),
  },
  E10: {
    message: ({ provider }) => `${provider} declined to answer this request.`,
    action: { panel: "editText", page: "close" },
  },
  E11: {
    message: ({ address }) =>
      `Luddy cannot reach Ollama at ${address}. Start Ollama, or check the address, then choose Test again.`,
    action: everywhere("testAgain"),
  },
  E12: {
    message: () =>
      "Ollama is running but refuses requests from Luddy. Allow Luddy's own address, then restart Ollama.",
    action: everywhere("showFix"),
  },
  E13: {
    message: ({ host }) => `Chrome has not given Luddy access to ${host}.`,
    action: { panel: "allowAccess", page: "openSettings" },
  },
  E14: {
    message: ({ model }) => `This text is too long for ${model}. Make it shorter, then try again.`,
    action: { panel: "editText", page: "editInSidePanel", draft: "editDraft" },
  },
} as const satisfies Record<ErrorCode, RequestError>;

const policy = {
  destination_changed: {
    message:
      "Your AI or search settings changed, so nothing was sent. Check where the text goes, then choose again.",
    action: null,
  },
  consent_missing: { message: "Luddy is off. Nothing was sent.", action: "reviewAndDecide" },
  mode_off: { message: "In-page mode is off, so nothing was sent.", action: "openSidePanel" },
  /** The first-search notice is shown in place of a message. */
  notice_needed: { message: null, action: null },
  busy: {
    message: "Luddy is still working on another request. Wait for it, or cancel it.",
    action: null,
  },
  rate_limited: {
    message: "Too many requests in one minute. Wait a moment, then choose again.",
    action: null,
  },
  messaging_page: {
    message: "Luddy is off on LinkedIn pages with private messages.",
    action: null,
  },
  only_links: {
    message: "This draft has only links, so there is nothing to change.",
    action: null,
  },
  invalid_request: {
    message: "Luddy could not use this request. Nothing was sent.",
    action: null,
  },
} as const satisfies Record<
  PolicyReason,
  Readonly<{ message: string | null; action: ErrorAction | null }>
>;

export const errors = { requests, policy, buttons } as const;
