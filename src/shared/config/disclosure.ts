import { HAS_IN_PAGE } from "./build-parts";
import { DISCLOSURE_VERSIONS } from "./disclosure-versions";

/**
 * The version of the disclosure on OB1 in this build. If it changes, Luddy is off until the user has
 * read the new text and agreed again (R-016). The screen sends it, the worker checks it.
 */
export const DISCLOSURE_VERSION = HAS_IN_PAGE
  ? DISCLOSURE_VERSIONS.withInPage
  : DISCLOSURE_VERSIONS.withoutInPage;
