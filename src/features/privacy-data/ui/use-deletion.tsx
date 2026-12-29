import { useState } from "react";
import { data as text } from "@/shared/i18n/en/data";
import { AlertDialog } from "@/shared/ui/alert-dialog";
import { rowHeading } from "@/shared/ui/data-row";
import type { StoredItem } from "./stored-items";

type Options = Readonly<{
  items: readonly StoredItem[];
  /** Where the focus goes after the last row. */
  afterLast: string;
  focusOn: (selector: string) => void;
  /** For the user who does not see that the row has changed. */
  announce: (words: string) => void;
}>;

/** The question before one item goes, and what follows from the answer. */
export function useDeletion({ items, afterLast, focusOn, announce }: Options) {
  const [item, setItem] = useState<StoredItem | null>(null);
  const [status, setStatus] = useState<"idle" | "busy" | "failed">("idle");
  const close = () => {
    setItem(null);
    setStatus("idle");
  };
  const confirm = async () => {
    if (!item) return;
    // Now, because the row of a key goes with the key.
    const next = items[items.findIndex(({ id }) => id === item.id) + 1];
    setStatus("busy");
    const { ok } = await item.remove();
    if (!ok) return setStatus("failed");
    close();
    announce(text.removal.deleted(item));
    focusOn(next ? rowHeading(next.id) : afterLast);
  };
  const words = { item: item?.item ?? "" };
  const dialog = (
    <AlertDialog
      open={item !== null}
      title={text.removal.title(words)}
      confirmLabel={text.buttons.deleteItem(words)}
      onConfirm={() => void confirm()}
      onCancel={close}
      isBusy={status === "busy"}
      error={status === "failed" && text.removal.failed(words)}
    >
      {item?.id === "consent" ? text.withdrawal.text : item?.reason}
    </AlertDialog>
  );
  return {
    ask: setItem,
    dialog,
    isBusy: ({ id }: StoredItem) => status === "busy" && item?.id === id,
  };
}
