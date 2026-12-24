import { useId, useState } from "react";
import { hrefOf } from "@/shared/config/routes";
import { data as text } from "@/shared/i18n/en/data";
import { noteErased } from "@/shared/lib/erased-notice";
import { ask } from "@/shared/messaging/client";
import { AlertDialog } from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";

type Status = "closed" | "open" | "busy" | "failed";

/** The end of ST5. `names`: what is stored now. */
export function DeleteEverything({ names }: Readonly<{ names: readonly string[] }>) {
  const id = useId();
  const [status, setStatus] = useState<Status>("closed");
  // As it was when the user was asked. The page behind the question changes while it runs.
  const [listed, setListed] = useState(names);
  const open = () => {
    setListed(names);
    setStatus("open");
  };
  const deleteAll = async () => {
    setStatus("busy");
    const { ok } = await ask("data.delete-all", {});
    if (!ok) return setStatus("failed");
    noteErased();
    window.location.hash = hrefOf("consent");
  };
  const { title, question, list, session, access, failed } = text.everything;
  return (
    <section aria-labelledby={id} className="flex flex-col items-start gap-4">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      <p>{text.everything.text}</p>
      <Button variant="destructive" onClick={open}>
        {text.buttons.deleteAll}
      </Button>
      <AlertDialog
        open={status !== "closed"}
        title={question}
        confirmLabel={text.buttons.deleteAll}
        isBusy={status === "busy"}
        error={status === "failed" && failed}
        onConfirm={() => void deleteAll()}
        onCancel={() => setStatus("closed")}
      >
        <p className="mb-2">{list}</p>
        <ul className="list-disc pl-5">
          {[...listed, session, access].map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </AlertDialog>
    </section>
  );
}
