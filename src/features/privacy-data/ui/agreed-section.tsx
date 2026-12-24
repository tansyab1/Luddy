import { useState } from "react";
import { Disclosure } from "@/features/consent/ui/disclosure";
import { hrefOf } from "@/shared/config/routes";
import { data as text } from "@/shared/i18n/en/data";
import { errors } from "@/shared/i18n/en/errors";
import { formatFullDate } from "@/shared/i18n/format";
import { ask } from "@/shared/messaging/client";
import type { StoredData } from "@/shared/messaging/contracts";
import { AlertDialog } from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { TextLink } from "@/shared/ui/text-link";

export const AGREED_HEADING = "[data-section=agreed] h2";

type Props = Readonly<{
  /** Null: not known yet. */
  data: StoredData | null;
  onWithdrawn: () => void;
}>;

function useWithdrawal(onWithdrawn: () => void) {
  const [status, setStatus] = useState<"closed" | "open" | "busy" | "failed">("closed");
  const withdraw = async () => {
    setStatus("busy");
    const { ok } = await ask("consent.withdraw", {});
    setStatus(ok ? "closed" : "failed");
    if (ok) onWithdrawn();
  };
  const dialog = (
    <AlertDialog
      open={status !== "closed"}
      title={text.withdrawal.title}
      confirmLabel={text.buttons.withdraw}
      isBusy={status === "busy"}
      error={status === "failed" && text.withdrawal.failed}
      onConfirm={() => void withdraw()}
      onCancel={() => setStatus("closed")}
    >
      {text.withdrawal.text}
    </AlertDialog>
  );
  return { ask: () => setStatus("open"), dialog };
}

/** The disclosure again, and the way out of it (AC-016d). */
export function AgreedSection({ data, onWithdrawn }: Props) {
  const withdrawal = useWithdrawal(onWithdrawn);
  const { consent } = data ?? {};
  return (
    <section data-section="agreed" className="flex flex-col gap-4">
      <h2 tabIndex={-1} className="text-lg font-semibold outline-none">
        {text.agreed.title}
      </h2>
      {consent && <p>{text.agreed.since({ date: formatFullDate(consent.agreedAt) })}</p>}
      <Disclosure heading="h3" />
      {consent && (
        <Button variant="outline" className="self-start" onClick={withdrawal.ask}>
          {text.buttons.withdraw}
        </Button>
      )}
      {data && !consent && (
        <div>
          <p>{text.agreed.missing}</p>
          <TextLink href={hrefOf("consent")}>{errors.buttons.reviewAndDecide}</TextLink>
        </div>
      )}
      {withdrawal.dialog}
    </section>
  );
}
