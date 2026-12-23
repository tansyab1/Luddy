/**
 * All English texts, joined by area. Code that runs in LinkedIn's page, or that a build can leave
 * out, imports its own area file, so that the other texts do not come along (RS-21).
 */
import { common } from "./en/common";
import { errors } from "./en/errors";
import { destination } from "./en/destination";
import { onboarding } from "./en/onboarding";
import { mode } from "./en/mode";
import { providers } from "./en/providers";
import { providerSettings } from "./en/provider-settings";
import { finish } from "./en/finish";
import { panel } from "./en/panel";
import { drafting } from "./en/drafting";
import { research } from "./en/research";
import { search } from "./en/search";
import { inPage } from "./en/in-page";
import { voice } from "./en/voice";
import { data } from "./en/data";
import { usage } from "./en/usage";
import { findings } from "./en/findings";

export const en = {
  common,
  errors,
  destination,
  onboarding,
  mode,
  providers,
  providerSettings,
  finish,
  panel,
  drafting,
  research,
  search,
  inPage,
  voice,
  data,
  usage,
  findings,
} as const;
