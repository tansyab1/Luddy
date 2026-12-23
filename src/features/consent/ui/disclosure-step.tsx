import { STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { StepHeader } from "@/shared/ui/step-header";

/** OB1. Its own task fills it. */
export const DisclosureStep = () => (
  <StepHeader step={1} total={STEP_ROUTES.length} title={common.app.titles.consent} isDisplay />
);
