import { STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { StepHeader } from "@/shared/ui/step-header";

/** OB4. Its own task fills it. */
export const FinishSetup = () => (
  <StepHeader step={4} total={STEP_ROUTES.length} title={common.app.titles.finish} />
);
