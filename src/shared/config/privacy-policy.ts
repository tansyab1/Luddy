import { PRIVACY_POLICY_URL } from "./build-parts";

/** In the package. Used until the build names the real policy (RS-28). */
const PRIVACY_DRAFT = "/privacy-draft.html";

export const PRIVACY_POLICY_HREF = PRIVACY_POLICY_URL || PRIVACY_DRAFT;
