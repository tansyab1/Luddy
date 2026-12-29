import { type ReactNode, useId } from "react";
import { Button } from "./button";

type DataRowProps = Readonly<{
  /** Marks the row, so that the focus can go to its heading. */
  id: string;
  name: string;
  /** What is stored, or that nothing is. */
  children: ReactNode;
  /** What it is for, or what a deletion means. */
  reason?: string | undefined;
  /** Null: there is nothing to delete. `name` is read out in place of the label. */
  deletion: Readonly<{ label: string; name: string; onDelete: () => void }> | null;
  /** In place of Delete, while it runs. */
  busy?: string | false;
  /** A link beside the value. */
  action?: ReactNode;
}>;

/** Where the focus goes after the row before it was deleted. */
export const rowHeading = (id: string) => `[data-row="${id}"] h3`;

/** One stored item with its value, its reason and its own Delete (design-system `DataRow`). */
export function DataRow(props: DataRowProps) {
  const { id, name, children, reason, deletion, busy = false, action } = props;
  const headingId = useId();
  return (
    <li
      aria-labelledby={headingId}
      aria-busy={busy !== false}
      data-row={id}
      className="flex flex-col items-start gap-3 border-b border-border py-5 md:flex-row md:justify-between md:gap-6"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h3 id={headingId} tabIndex={-1} className="text-base font-semibold outline-none">
          {name}
        </h3>
        <div className="flex min-w-0 flex-col gap-1 wrap-anywhere">{children}</div>
        {reason && <p className="text-sm text-muted-foreground">{reason}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-3 empty:hidden">
        {action}
        {busy !== false && <p className="text-sm text-muted-foreground">{busy}</p>}
        {deletion && busy === false && (
          <Button
            size="sm"
            variant="outline"
            aria-label={deletion.name}
            onClick={deletion.onDelete}
          >
            {deletion.label}
          </Button>
        )}
      </div>
    </li>
  );
}
