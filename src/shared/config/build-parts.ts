/**
 * What this build contains, fixed when it is made. The bundler replaces each name with its value,
 * so code behind `HAS_…` is dropped from a package that leaves the part out:
 *
 *   const adapters = [openAi, ...(HAS_GEMINI ? [gemini] : [])];
 */
import type { BuildMode, ReleaseChannel, SearchServiceId } from "./build-settings";

declare const __LUDDY_MODE__: BuildMode;
declare const __LUDDY_CHANNEL__: ReleaseChannel | null;
declare const __LUDDY_SEARCH_SERVICES__: readonly SearchServiceId[];
declare const __LUDDY_HAS_TAVILY__: boolean;
declare const __LUDDY_HAS_GEMINI__: boolean;
declare const __LUDDY_HAS_IN_PAGE__: boolean;
declare const __LUDDY_PRIVACY_POLICY_URL__: string;

export const BUILD_MODE = __LUDDY_MODE__;
/** `null` marks a development build, which is never released. */
export const RELEASE_CHANNEL = __LUDDY_CHANNEL__;
export const SEARCH_SERVICE_IDS = __LUDDY_SEARCH_SERVICES__;
export const HAS_TAVILY = __LUDDY_HAS_TAVILY__;
export const HAS_GEMINI = __LUDDY_HAS_GEMINI__;
export const HAS_IN_PAGE = __LUDDY_HAS_IN_PAGE__;
/** Empty in development builds, which show the draft text from the package instead (RS-28). */
export const PRIVACY_POLICY_URL = __LUDDY_PRIVACY_POLICY_URL__;
