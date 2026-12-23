import { STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { StepHeader } from "@/shared/ui/step-header";

/** OB2. Its own task fills it. */
export const ModeStep = () => (
  <StepHeader step={2} total={STEP_ROUTES.length} title={common.app.titles.mode} />
);
