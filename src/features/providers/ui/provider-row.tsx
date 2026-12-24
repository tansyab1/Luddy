import type { ReactNode } from "react";
import { errors } from "@/shared/i18n/en/errors";
import { providerSettings as text } from "@/shared/i18n/en/provider-settings";
import { providers } from "@/shared/i18n/en/providers";
import { Alert } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { common } from "@/shared/i18n/en/common";
import { keyWords, placeOf, type ProviderRow } from "./provider-rows";
import { ACTIONS } from "./use-row-focus";

type RowProps = Readonly<{
  id: string;
  row: ProviderRow;
  hasAccess: boolean;
  /** The form of this provider, if it is open. */
  form: ReactNode;
  busy: "use" | "discard" | "delete-key" | null;
  hasFailed: boolean;
  onUse: () => void;
  onEdit: (field?: "key") => void;
  onClose: () => void;
  onRemove: () => void;
  onDiscard: () => void;
  onDeleteKey: () => void;
  onAllow: () => void;
}>;

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex min-w-0 gap-2">
    <dt className="shrink-0 text-muted-foreground">{name}</dt>
    <dd className="min-w-0 wrap-anywhere">{children}</dd>
  </div>
);

/** What keeps the provider from working, each with the button that puts it right. */
const Problems = ({ row, hasAccess, busy, onAllow, onEdit, onDeleteKey }: RowProps) => {
  const { secret, baseUrl } = row.shown;
  const { host } = new URL(baseUrl);
  const small = { size: "sm", variant: "outline" } as const;
  return (
    <>
      {secret?.status === "gone" && (
        <Alert
          variant="warning"
          actions={
            <Button {...small} onClick={() => onEdit("key")}>
              {text.buttons.enterKey}
            </Button>
          }
        >
          {text.keys.gone}
        </Alert>
      )}
      {secret?.status === "damaged" && (
        <Alert
          variant="danger"
          actions={
            <Button {...small} isLoading={busy === "delete-key"} onClick={onDeleteKey}>
              {text.buttons.deleteKey}
            </Button>
          }
        >
          {text.keys.damaged}
        </Alert>
      )}
      {!hasAccess && (
        <Alert
          variant="warning"
          actions={
            <Button {...small} onClick={onAllow}>
              {errors.buttons.allowAccess}
            </Button>
          }
        >
          {errors.requests.E13.message({ provider: "", model: "", host, address: baseUrl })}
        </Alert>
      )}
    </>
  );
};

/** What else the user should know, also when everything works. */
const Notes = ({ row: { provider, saved, newer }, busy, onDiscard }: RowProps) => (
  <>
    {provider === "ollama" && saved?.place === "cloud" && (
      <Alert variant="info">{providers.connect.models.cloudNote}</Alert>
    )}
    {newer && (
      <Alert
        variant="info"
        actions={
          <Button size="sm" variant="outline" isLoading={busy === "discard"} onClick={onDiscard}>
            {text.buttons.discard}
          </Button>
        }
      >
        {text.tried({ model: newer.model, last4: newer.secret?.last4 ?? null })}
      </Alert>
    )}
  </>
);

const Actions = ({ row, busy, onUse, onEdit, onRemove }: RowProps) => (
  <div className="flex flex-wrap gap-2">
    {row.saved && !row.isActive && (
      <Button size="sm" variant="outline" isLoading={busy === "use"} onClick={onUse}>
        {text.buttons.use}
      </Button>
    )}
    <Button size="sm" variant="ghost" data-action={ACTIONS.edit} onClick={() => onEdit()}>
      {text.buttons.edit}
    </Button>
    <Button size="sm" variant="ghost" onClick={onRemove}>
      {text.buttons.remove}
    </Button>
  </div>
);

/** One provider of the list, with its form in the same place while it is edited. */
export function ProviderRowItem(props: RowProps) {
  const { id, row, form, hasFailed, onClose } = props;
  const { provider, isActive, shown, saved } = row;
  const key = keyWords(shown);
  return (
    <li
      aria-labelledby={id}
      data-provider={provider}
      className="flex flex-col gap-4 border-b border-border py-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 id={id} tabIndex={-1} className="text-base font-semibold outline-none">
            {providers.names[provider]}
          </h3>
          {isActive && <Badge variant="active">{text.active}</Badge>}
          <Badge>{saved ? placeOf(saved) : text.notTested}</Badge>
        </div>
        {form ? (
          <Button size="sm" variant="ghost" onClick={onClose}>
            {common.buttons.close}
          </Button>
        ) : (
          <Actions {...props} />
        )}
      </div>
      {!form && (
        <dl className="flex flex-col gap-1 text-sm">
          <Fact name={text.model}>{shown.model}</Fact>
          {key && <Fact name={text.key}>{key}</Fact>}
        </dl>
      )}
      {hasFailed && <Alert variant="danger">{text.notChanged}</Alert>}
      {!form && <Problems {...props} />}
      {!form && <Notes {...props} />}
      {form}
    </li>
  );
}
