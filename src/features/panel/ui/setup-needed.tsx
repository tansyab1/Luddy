import type { ReactNode } from "react";
import { type StepName, STEP_ROUTES } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { panel } from "@/shared/i18n/en/panel";
import type { PublicState } from "@/shared/messaging/contracts";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { openApp } from "./open-app";

export type MissingStep = Exclude<StepName, "finish">;

const ACTION_CLASSES = "w-full @regular:w-auto";

/** The step that the panel needs before it can work, or null. */
export function missingStep({
  consent,
  mode,
  destination,
}: Pick<PublicState, "consent" | "mode" | "destination">): MissingStep | null {
  if (consent !== "given") return "consent";
  if (!mode) return "mode";
  return destination ? null : "connect";
}

const Frame = ({
  title,
  children,
  isAlert = false,
}: {
  title: string;
  children: ReactNode;
  isAlert?: boolean;
}) => (
  <div role={isAlert ? "alert" : undefined} className="flex flex-col items-start gap-3 pt-4">
    <h2 className="text-xl font-semibold text-balance">{title}</h2>
    {children}
  </div>
);

/** SP3: why the panel cannot work yet, and the one way on. */
export const SetupNeeded = ({ step }: { step: MissingStep }) => {
  const { title, text } = panel.setup[step];
  return (
    <div className="flex flex-col">
      <p className="text-sm text-muted-foreground tabular-nums">
        {common.app.step({ step: STEP_ROUTES.indexOf(step) + 1, total: STEP_ROUTES.length })}
      </p>
      <Frame title={title}>
        <p className="mb-2">{text}</p>
        <Button className={ACTION_CLASSES} onClick={() => openApp(step)}>
          {panel.buttons[step]}
        </Button>
      </Frame>
    </div>
  );
};

type ReadErrorProps = Readonly<{ title: string; onTryAgain: () => void }>;

export const ReadError = ({ title, onTryAgain }: ReadErrorProps) => (
  <Frame title={title} isAlert>
    <div className="mt-2 flex w-full flex-wrap gap-2">
      <Button className={ACTION_CLASSES} onClick={onTryAgain}>
        {common.buttons.tryAgain}
      </Button>
      <Button variant="outline" className={ACTION_CLASSES} onClick={() => openApp("data")}>
        {common.buttons.openData}
      </Button>
    </div>
  </Frame>
);

export const Loading = () => (
  <div className="flex flex-col gap-3">
    <p className="text-sm text-muted-foreground">{common.loading}</p>
    <Skeleton lines={2} />
  </div>
);
