import { useId, useState } from "react";
import { common } from "@/shared/i18n/en/common";
import { providerSettings as text } from "@/shared/i18n/en/provider-settings";
import { providers } from "@/shared/i18n/en/providers";
import type { ProviderType } from "@/shared/messaging/errors";
import { AlertDialog } from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { ConnectForm } from "./connect-form";
import { ProviderChoice, useProviderChoice } from "./connect-provider";
import { knownKeyOf, lastValuesOf, startValues } from "./connect-values";
import { PROVIDER_FORMS } from "./provider-forms";
import { ProviderRowItem } from "./provider-row";
import { type ProviderRow, rowsOf, type Settings } from "./provider-rows";
import { useHostAccess } from "./use-host-access";
import { useProviderActions } from "./use-provider-actions";
import { ACTIONS, ADD, editOf, headingOf, useRowFocus } from "./use-row-focus";

const OFFERED = (Object.keys(PROVIDER_FORMS) as ProviderType[]).filter(
  (type) => PROVIDER_FORMS[type] !== null,
);

/** `add` keeps the providers that it offered at first, so that none goes while it is tested. */
type Open =
  | Readonly<{ kind: "edit"; provider: ProviderType }>
  | Readonly<{ kind: "add"; offered: readonly ProviderType[] }>;

const notIn = (rows: readonly ProviderRow[]) =>
  OFFERED.filter((type) => !rows.some(({ provider }) => provider === type));

function openAt(first: ProviderType | undefined, rows: readonly ProviderRow[]): Open | null {
  if (!first || !OFFERED.includes(first)) return null;
  const isThere = rows.some(({ provider }) => provider === first);
  return isThere ? { kind: "edit", provider: first } : { kind: "add", offered: notIn(rows) };
}

/** The one form that can be open, in a row or below the list. */
function useOpenForm(settings: Settings, rows: readonly ProviderRow[], first?: ProviderType) {
  const [open, setOpen] = useState(() => openAt(first, rows));
  const choice = useProviderChoice(settings, first ?? "");
  const { form, control } = choice;

  const fill = (provider: ProviderType) => {
    const values = lastValuesOf(provider, settings) ?? startValues()[provider];
    form.clearErrors(provider);
    form.setValue(provider, { ...values, key: "" });
  };
  const edit = (provider: ProviderType, field?: "key") => {
    fill(provider);
    choice.choose(provider);
    setOpen({ kind: "edit", provider });
    const start = PROVIDER_FORMS[provider]?.address.kind === "own" ? "baseUrl" : "key";
    // After the fields are there.
    setTimeout(() => form.setFocus(`${provider}.${field ?? start}`), 0);
  };
  const add = () => {
    choice.choose("");
    setOpen({ kind: "add", offered: notIn(rows) });
    choice.focusChoice();
  };
  /** Also stops a test that runs, and forgets a key that was typed. */
  const close = () => {
    control.reset();
    if (choice.provider) fill(choice.provider);
    setOpen(null);
  };
  /** From a custom endpoint that turned out to be an Ollama. */
  const setUpOllama = (origin: string) => {
    if (rows.some(({ provider }) => provider === "ollama")) edit("ollama");
    else setOpen({ kind: "add", offered: notIn(rows) });
    choice.setUpOllama(origin);
  };
  return { open, choice, edit, add, close, setUpOllama };
}
type OpenForm = ReturnType<typeof useOpenForm>;

type FormProps = Readonly<{
  settings: Settings;
  opened: OpenForm;
  place: "row" | "list";
  onClose: () => void;
}>;

function OpenedForm({ settings, opened, place, onClose }: FormProps) {
  const { provider, form, control, focusChoice } = opened.choice;
  const description = provider && PROVIDER_FORMS[provider];
  if (!provider || !description) return null;
  const { activeProvider } = settings;
  return (
    <ConnectForm
      key={provider}
      {...{ provider, description, form, control, place }}
      knownKey={knownKeyOf(provider, settings)}
      isForUse={activeProvider === null || activeProvider === provider}
      onDone={onClose}
      onSwitch={place === "row" ? onClose : focusChoice}
      onSetUpOllama={opened.setUpOllama}
    />
  );
}

type AddProviderProps = Omit<FormProps, "place"> & Readonly<{ offered: readonly ProviderType[] }>;

/** The choice of another provider, with its form below. */
function AddProvider({ offered, ...props }: AddProviderProps) {
  const id = useId();
  const { group, provider, choose } = props.opened.choice;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h2 id={id} className="text-lg font-semibold">
          {text.add}
        </h2>
        <Button size="sm" variant="ghost" onClick={props.onClose}>
          {common.buttons.close}
        </Button>
      </div>
      <ProviderChoice
        ref={group}
        only={offered}
        value={provider}
        onChange={choose}
        label={text.add}
      />
      <OpenedForm {...props} place="list" />
    </section>
  );
}

/** What Remove asks, and where the focus goes afterwards. */
function useRemoval(
  rows: readonly ProviderRow[],
  actions: ReturnType<typeof useProviderActions>,
  focusOn: (selector: string) => void,
) {
  const [provider, setProvider] = useState<ProviderType | null>(null);
  const confirm = async () => {
    if (!provider) return;
    const index = rows.findIndex((row) => row.provider === provider);
    const next = rows[index + 1] ?? rows[index - 1];
    if (!(await actions.run("remove", provider))) return;
    setProvider(null);
    focusOn(next ? headingOf(next.provider) : ADD);
  };
  const cancel = () => {
    setProvider(null);
    actions.clear();
  };
  const name = provider ? providers.names[provider] : "";
  const dialog = (
    <AlertDialog
      open={provider !== null}
      title={text.removal.title({ provider: name })}
      confirmLabel={text.removal.confirm({ provider: name })}
      onConfirm={() => void confirm()}
      onCancel={cancel}
      isBusy={provider !== null && actions.isBusy("remove", provider)}
      error={provider !== null && actions.hasFailed("remove", provider) && text.removal.failed}
    >
      {text.removal.body}
    </AlertDialog>
  );
  return { ask: setProvider, dialog };
}

const ROW_ACTIONS = ["use", "discard", "delete-key"] as const;

type RowContext = Readonly<{
  id: string;
  settings: Settings;
  opened: OpenForm;
  actions: ReturnType<typeof useProviderActions>;
  access: ReturnType<typeof useHostAccess>;
  focusOn: (selector: string) => void;
  close: (selector: string) => void;
  onRemove: (provider: ProviderType) => void;
}>;

/** What each row shows and does. */
function rowPropsOf(context: RowContext) {
  const { id, settings, opened, actions, access, focusOn, close, onRemove } = context;
  const run = async (action: (typeof ROW_ACTIONS)[number], provider: ProviderType) => {
    if (await actions.run(action, provider)) focusOn(headingOf(provider));
  };
  const allow = async (provider: ProviderType, baseUrl: string) => {
    if (await access.allow(baseUrl)) focusOn(headingOf(provider));
  };
  return (row: ProviderRow) => {
    const { provider, shown } = row;
    const isOpen = opened.open?.kind === "edit" && opened.open.provider === provider;
    const closeRow = () => close(editOf(provider));
    return {
      id: `${id}-${provider}`,
      row,
      hasAccess: !access.isMissing(shown.baseUrl),
      form: isOpen && <OpenedForm {...{ settings, opened }} place="row" onClose={closeRow} />,
      busy: ROW_ACTIONS.find((action) => actions.isBusy(action, provider)) ?? null,
      hasFailed: ROW_ACTIONS.some((action) => actions.hasFailed(action, provider)),
      onUse: () => void run("use", provider),
      onEdit: (field?: "key") => opened.edit(provider, field),
      onClose: closeRow,
      onRemove: () => onRemove(provider),
      onDiscard: () => void run("discard", provider),
      onDeleteKey: () => void run("delete-key", provider),
      onAllow: () => void allow(provider, shown.baseUrl),
    };
  };
}

type ProviderListProps = Readonly<{ settings: Settings; first?: ProviderType | undefined }>;

export function ProviderList({ settings, first }: ProviderListProps) {
  const id = useId();
  const listId = `${id}-list`;
  const all = rowsOf(settings);
  const opened = useOpenForm(settings, all, first);
  const actions = useProviderActions();
  const access = useHostAccess(all.map(({ shown }) => shown.baseUrl));
  const { root, focusOn, forget } = useRowFocus(settings);
  const removal = useRemoval(all, actions, focusOn);
  const { open } = opened;
  const offered = open?.kind === "add" ? open.offered : [];
  // One that is just being added stands in its form only.
  const rows = all.filter(({ provider }) => !offered.includes(provider));

  const close = (selector: string) => {
    opened.close();
    focusOn(selector);
  };
  const tools = { id, settings, opened, actions, access, focusOn, close, onRemove: removal.ask };
  const rowProps = rowPropsOf(tools);
  return (
    <div ref={root} onPointerDownCapture={forget} onKeyDownCapture={forget}>
      {rows.length > 0 && (
        <section aria-labelledby={listId} className="mb-10">
          <h2 id={listId} className="border-b border-border pb-3 text-lg font-semibold">
            {text.configured}
          </h2>
          <ul>
            {rows.map((row) => (
              <ProviderRowItem key={row.provider} {...rowProps(row)} />
            ))}
          </ul>
        </section>
      )}
      {open?.kind === "add" ? (
        <AddProvider {...{ settings, opened }} offered={offered} onClose={() => close(ADD)} />
      ) : (
        <AddButton isEmpty={all.length === 0} isFull={notIn(all).length === 0} onAdd={opened.add} />
      )}
      {removal.dialog}
    </div>
  );
}

const AddButton = (props: { isEmpty: boolean; isFull: boolean; onAdd: () => void }) => {
  if (props.isFull) return null;
  return (
    <div className="flex flex-col items-start gap-4">
      {props.isEmpty && <p>{text.empty}</p>}
      <Button
        size={props.isEmpty ? "lg" : "default"}
        variant={props.isEmpty ? "default" : "outline"}
        data-action={ACTIONS.add}
        onClick={props.onAdd}
      >
        {props.isEmpty ? text.buttons.connect : text.buttons.add}
      </Button>
    </div>
  );
};
