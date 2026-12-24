import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import { type ReactNode, useRef } from "react";
import { common } from "@/shared/i18n/en/common";
import { Alert } from "./alert";
import { Button } from "./button";

type AlertDialogProps = Readonly<{
  open: boolean;
  /** Names the thing: "Delete your voice profile?" */
  title: string;
  /** What will happen. */
  children: ReactNode;
  /** Names the thing again: "Delete voice profile". */
  confirmLabel: string;
  variant?: "default" | "destructive";
  /** The dialog stays open: close it when the work is done. */
  onConfirm: () => void;
  onCancel: () => void;
  /** The work has started. The dialog cannot be left until it ends. */
  isBusy?: boolean;
  /** Why the work failed. */
  error?: ReactNode;
}>;

/** Focus goes back to what opened the dialog, unless that was deleted. Then the caller moves it. */
function useReturnFocus() {
  const opener = useRef<Element | null>(null);
  return {
    /** Radix calls this before it moves the focus into the dialog. */
    remember: () => {
      opener.current = document.activeElement;
    },
    giveBack: (event: Event) => {
      event.preventDefault();
      if (opener.current instanceof HTMLElement && opener.current.isConnected) {
        opener.current.focus();
      }
    },
  };
}

/**
 * The last question before something is deleted, also changes that are not saved, or before consent is
 * withdrawn, and for nothing else. It is
 * a portal, so it is for extension pages only, never for LinkedIn's page.
 */
export function AlertDialog(props: AlertDialogProps) {
  const { open, title, children, confirmLabel, variant = "destructive" } = props;
  const { onConfirm, onCancel, isBusy = false, error } = props;
  const focus = useReturnFocus();
  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen && !isBusy) onCancel();
  };
  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className="fixed inset-0 z-overlay grid place-items-center overflow-y-auto bg-background/80 p-4 transition-opacity duration-normal ease-out-expo motion-reduce:transition-none starting:opacity-0">
          <AlertDialogPrimitive.Content
            data-slot="alert-dialog"
            onOpenAutoFocus={focus.remember}
            onCloseAutoFocus={focus.giveBack}
            className="z-modal flex w-full max-w-112 flex-col gap-4 rounded-lg border bg-popover p-6 text-popover-foreground shadow-overlay"
          >
            <AlertDialogPrimitive.Title className="text-lg font-semibold wrap-anywhere">
              {title}
            </AlertDialogPrimitive.Title>
            <AlertDialogPrimitive.Description asChild>
              <div className="text-base wrap-anywhere">{children}</div>
            </AlertDialogPrimitive.Description>
            {error && <Alert variant="danger">{error}</Alert>}
            <div className="flex flex-wrap justify-end gap-3">
              <AlertDialogPrimitive.Cancel asChild>
                <Button variant="outline" disabled={isBusy}>
                  {common.buttons.cancel}
                </Button>
              </AlertDialogPrimitive.Cancel>
              <Button variant={variant} isLoading={isBusy} onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </div>
          </AlertDialogPrimitive.Content>
        </AlertDialogPrimitive.Overlay>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
