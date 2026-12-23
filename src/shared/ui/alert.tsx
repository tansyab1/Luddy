import { cva } from "class-variance-authority";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import type { ReactNode } from "react";
import { common } from "@/shared/i18n/en/common";
import { cn } from "@/shared/lib/cn";
import { Button } from "./button";

const ICON_STROKE = 1.75;
const ICONS = { info: Info, warning: TriangleAlert, danger: CircleAlert, success: CircleCheck };

type AlertVariant = keyof typeof ICONS;

const alertVariants = cva("flex gap-3 rounded-md border border-transparent p-3 text-sm", {
  variants: {
    variant: {
      info: "bg-info-subtle",
      warning: "bg-warning-subtle",
      danger: "bg-danger-subtle",
      success: "bg-success-subtle",
    },
  },
});

const iconVariants = cva("mt-0.5 size-4 shrink-0", {
  variants: {
    variant: {
      info: "text-info",
      warning: "text-warning",
      danger: "text-danger",
      success: "text-success",
    },
  },
});

type AlertProps = Readonly<{
  variant: AlertVariant;
  title?: ReactNode;
  children?: ReactNode;
  /** Buttons for the next step, the most useful one first. */
  actions?: ReactNode;
  /** Shows a close button. Leave it out for a notice that must stay visible. */
  onDismiss?: () => void;
  id?: string;
  className?: string;
}>;

/** What happened and how to go on, at the place where it happened. */
export function Alert(props: AlertProps) {
  const { variant, title, children, actions, onDismiss, id, className } = props;
  const Icon = ICONS[variant];
  return (
    <div
      id={id}
      role={variant === "danger" ? "alert" : "status"}
      className={cn(alertVariants({ variant }), "text-foreground", className)}
    >
      <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className={iconVariants({ variant })} />
      <div className="min-w-0 flex-1 wrap-break-word">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div>{children}</div>}
        {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
      </div>
      {onDismiss && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={common.buttons.dismiss}
          className="-my-1.5 -mr-1.5 shrink-0"
          onClick={onDismiss}
        >
          <X aria-hidden="true" strokeWidth={ICON_STROKE} />
        </Button>
      )}
    </div>
  );
}
