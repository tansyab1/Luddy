import { useState } from "react";
import type { Incoming, PostContext, Workspace } from "@/shared/messaging/contracts";
import {
  type Base,
  baseOf,
  fieldsOf,
  firstBase,
  hasWords,
  isSame,
  type SourceFields,
  sourceFrom,
  withWords,
} from "./source-fields";

type Options = Readonly<{
  workspace: Workspace | null;
  incoming: Incoming | null;
  /** The text on the screen is being sent, so it must not change now. */
  isRunning: boolean;
}>;
type Missing = "post" | "target" | null;

const missingIn = ({ task }: SourceFields, source: PostContext): Missing => {
  if (task === "reply") return source.target === null ? "target" : null;
  return source.text.trim() === "" ? "post" : null;
};

/** Changes when the stored work is about another text, or has other drafts. */
const versionOf = (workspace: Workspace | null) =>
  workspace && `${workspace.draftSet?.setId} ${workspace.source.text}`;

/** The text on the screen, which follows what comes from other places. */
function useFields({ workspace, incoming, isRunning }: Options) {
  const [base, setBase] = useState<Base>(() => firstBase(workspace, incoming));
  const [fields, setFields] = useState(() => fieldsOf(base));
  const [isFolded, setFolded] = useState(Boolean(workspace?.draftSet) && !incoming?.source);
  const [takenId, setTakenId] = useState(incoming?.incomingId);
  const version = versionOf(workspace);
  const [seenVersion, setSeenVersion] = useState(version);
  /** Would replace what the user has typed, so the user decides. */
  const [waiting, setWaiting] = useState<PostContext | null>(null);

  const isChanged = !isSame(fields, fieldsOf(base));
  /** Typed, and in no stored work: it would be lost. */
  const isOnlyHere =
    isChanged && hasWords(fields) && !(workspace && isSame(fields, fieldsOf(workspace)));
  const take = (next: Base, isUsed: boolean) => {
    setWaiting(null);
    setBase(next);
    setFields(fieldsOf(next));
    setFolded(isUsed);
  };
  if (incoming && incoming.incomingId !== takenId && !isRunning) {
    setTakenId(incoming.incomingId);
    const { source: next } = incoming;
    if (next && isOnlyHere) setWaiting(next);
    else if (next) take(baseOf(next, fields.task), false);
  } else if (version !== seenVersion) {
    setSeenVersion(version);
    // Work of another place, for example of the card in the page. What the user typed here stays.
    if (workspace && !isChanged && !incoming?.source) take(workspace, workspace.draftSet !== null);
  }
  /**
   * Null: no other text waits for an answer of the user. While a request runs, the question waits:
   * the job would end with the text that it has sent, and the new one would be lost.
   */
  const newText = !isRunning &&
    waiting && {
      keep: () => setWaiting(null),
      use: () => {
        const next = baseOf(waiting, fields.task);
        take(next, false);
        // A post that was missing: the comments of the user belong to it, and it says nothing of them.
        const isPostOnly = waiting.target === null && waiting.comments.length === 0;
        if (fields.post.trim() !== "" || next.task !== fields.task || !isPostOnly) return;
        setFields({ ...fieldsOf(next), target: fields.target, comments: fields.comments });
      },
    };
  return { base, fields, setFields, isFolded, setFolded, isChanged, newText };
}

/** The text to work on: what Luddy got, and what the user has made of it. */
export function useSource({ incoming, ...options }: Options) {
  const { setFields, setFolded, ...shown } = useFields({
    ...options,
    incoming: withWords(incoming),
  });
  const { base, fields, isFolded, isChanged, newText } = shown;
  /** With the text for which it was found, so that it goes when another text comes. */
  const [found, setFound] = useState<Readonly<{ missing: Missing; base: Base }> | null>(null);

  const source = sourceFrom(fields, base);
  const change = (part: Partial<SourceFields>) => {
    setFields({ ...fields, ...part });
    setFound(null);
  };
  /** False: there is no text for this task. */
  const check = (): boolean => {
    const missing = missingIn(fields, source);
    setFound({ missing, base });
    if (missing) setFolded(false);
    return missing === null;
  };
  const { origin = "pasted", isShortened = false } = base.source ?? {};
  const [fold, unfold] = [() => setFolded(true), () => setFolded(false)];
  return {
    ...{ fields, source, origin, isShortened, isChanged, isFolded, newText },
    ...{ change, check, fold, unfold },
    missing: found?.base === base ? found.missing : null,
    /** The text came with a comment whose post is not visible. */
    isWithoutPost: base.source?.text === "" && base.source.target !== null,
  };
}
