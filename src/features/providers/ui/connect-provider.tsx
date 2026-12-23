import { STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { StepHeader } from "@/shared/ui/step-header";

/** OB3. Its own task fills it. */
export const ConnectProvider = () => (
  <StepHeader step={3} total={STEP_ROUTES.length} title={common.app.titles.connect} />
);
