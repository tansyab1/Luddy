import { useState } from "react";
import type { Incoming, PostContext, Workspace } from "@/shared/messaging/contracts";
import {
  type Base,
  baseOf,
  fieldsOf,
  firstBase,
  isSame,
  type SourceFields,
  sourceFrom,
} from "./source-fields";

type Options = Readonly<{
  workspace: Workspace | null;
  incoming: Incoming | null;
  /** The text on the screen is being sent, so it must not change now. */
  isRunning: boolean;
}>;
type Missing = "post" | "target" | null;

const missingIn = ({ task, target }: SourceFields, source: PostContext): Missing => {
  if (task === "reply") return target.trim() === "" ? "target" : null;
  return source.text.trim() === "" ? "post" : null;
};

/** Changes when the stored work is about another text, or has other drafts. */
const versionOf = (workspace: Workspace | null) =>
  workspace && `${workspace.draftSet?.setId} ${workspace.source.text}`;

/** The text to work on: what Luddy got, and what the user has made of it. */
export function useSource({ workspace, incoming, isRunning }: Options) {
  const [base, setBase] = useState<Base>(() => firstBase(workspace, incoming));
  const [fields, setFields] = useState(() => fieldsOf(base));
  const [isFolded, setFolded] = useState(Boolean(workspace?.draftSet) && !incoming?.source);
  const [missing, setMissing] = useState<Missing>(null);
  const [takenId, setTakenId] = useState(incoming?.incomingId);
  const version = versionOf(workspace);
  const [seenVersion, setSeenVersion] = useState(version);

  const isChanged = !isSame(fields, fieldsOf(base));
  const take = (next: Base, isUsed: boolean) => {
    setBase(next);
    setFields(fieldsOf(next));
    setFolded(isUsed);
    setMissing(null);
  };
  if (incoming && incoming.incomingId !== takenId && !isRunning) {
    setTakenId(incoming.incomingId);
    if (incoming.source) take(baseOf(incoming.source, fields.task), false);
  } else if (version !== seenVersion) {
    setSeenVersion(version);
    // Work of another place, for example of the card in the page. What the user typed here stays.
    if (workspace && !isChanged && !incoming?.source) take(workspace, workspace.draftSet !== null);
  }

  const source = sourceFrom(fields, base);
  const change = (part: Partial<SourceFields>) => {
    setFields({ ...fields, ...part });
    setMissing(null);
  };
  /** False: there is no text for this task. */
  const check = (): boolean => {
    const next = missingIn(fields, source);
    setMissing(next);
    if (next) setFolded(false);
    return next === null;
  };
  const { origin = "pasted", isShortened = false } = base.source ?? {};
  const [fold, unfold] = [() => setFolded(true), () => setFolded(false)];
  return {
    ...{ fields, source, origin, isShortened, isChanged, isFolded, missing },
    ...{ change, check, fold, unfold },
    /** The text came with a comment whose post is not visible. */
    isWithoutPost: base.source?.text === "" && base.source.target !== null,
  };
}
