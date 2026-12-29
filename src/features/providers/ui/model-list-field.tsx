import { useEffect, useRef } from "react";
import { Controller, type UseFormReturn } from "react-hook-form";
import { providers } from "@/shared/i18n/en/providers";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { Field } from "@/shared/ui/field";
import { Select } from "@/shared/ui/select";
import { isOnThisComputer } from "../domain/addresses";
import { Failure, FocusedResult, shownFor } from "./connection-result";
import type { ConnectValues } from "./connect-values";
import type { ListedModels, ModelList } from "./use-model-list";

const text = providers.connect;

type ModelListFieldProps = Readonly<{
  form: UseFormReturn<ConnectValues>;
  list: ModelList;
  isDisabled: boolean;
  /** Asks Ollama, in the click itself, because Chrome may have to ask the user first. */
  onLoad: () => void;
  onEdit: () => void;
}>;

/** Where text goes with the chosen model, if it leaves this computer. */
function PlaceNote({ models, model, baseUrl }: { models: ListedModels } & Place) {
  const isCloud = models.find(({ name }) => name === model)?.runs === "cloud";
  if (!isOnThisComputer(baseUrl.trim()))
    return <Alert variant="info">{text.models.elsewhereNote}</Alert>;
  return isCloud && <Alert variant="info">{text.models.cloudNote}</Alert>;
}
type Place = Readonly<{ model: string; baseUrl: string }>;

const CheckAgain = ({ onLoad }: Pick<ModelListFieldProps, "onLoad">) => (
  <Button variant="outline" size="sm" className="self-start" onClick={onLoad}>
    {providers.buttons.checkAgain}
  </Button>
);

const optionsOf = (models: ListedModels) =>
  models.map(({ name, runs }) => ({
    value: name,
    label: runs === "cloud" ? text.models.inCloud({ model: name }) : name,
  }));

function Choice(props: Omit<ModelListFieldProps, "list"> & { models: ListedModels }) {
  const { form, models, isDisabled, onLoad, onEdit } = props;
  const { model, baseUrl } = form.watch("ollama");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const { getValues, setValue } = form;
  useEffect(() => {
    // The button that asked for the list is gone.
    if (document.activeElement === document.body) trigger.current?.focus();
  }, []);
  useEffect(() => {
    const isListed = models.some(({ name }) => name === getValues("ollama.model"));
    if (!isListed) setValue("ollama.model", "");
  }, [models, getValues, setValue]);
  return (
    <>
      <Controller
        control={form.control}
        name="ollama.model"
        render={({ field: { ref, value, onChange }, fieldState: { error } }) => (
          <Field label={text.model} error={error?.message} isSubmitError isDisabled={isDisabled}>
            <Select
              ref={(element) => {
                ref(element);
                trigger.current = element;
              }}
              options={optionsOf(models)}
              value={value}
              placeholder={text.chooseModel}
              onValueChange={(next) => {
                onChange(next);
                form.clearErrors("ollama.model");
                onEdit();
              }}
            />
          </Field>
        )}
      />
      <PlaceNote {...{ models, model, baseUrl }} />
      <CheckAgain onLoad={onLoad} />
    </>
  );
}

/** The model of Ollama: one of the installed ones, once Ollama has named them. */
export function ModelListField(props: ModelListFieldProps) {
  const { list, form, onLoad } = props;
  if (list.status === "ready" && list.models.length > 0) {
    return <Choice {...props} models={list.models} />;
  }
  if (list.status === "ready") {
    return (
      <FocusedResult key="empty">
        <Alert variant="info" actions={<CheckAgain onLoad={onLoad} />}>
          {text.models.none}
        </Alert>
      </FocusedResult>
    );
  }
  if (list.status === "failed") {
    const model = form.getValues("ollama.model");
    const shown = shownFor(list.error, { provider: "ollama", model, baseUrl: list.baseUrl });
    return (
      <FocusedResult key="failed">
        <Failure shown={shown} onFix={onLoad} />
      </FocusedResult>
    );
  }
  const isLoading = list.status === "loading";
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="status" className="text-sm font-medium empty:hidden">
        {isLoading && text.models.finding}
      </p>
      <Button size="lg" className="w-full md:w-auto" isLoading={isLoading} onClick={onLoad}>
        {providers.buttons.findModels}
      </Button>
      <p className="text-sm text-muted-foreground">{text.models.help}</p>
    </div>
  );
}
