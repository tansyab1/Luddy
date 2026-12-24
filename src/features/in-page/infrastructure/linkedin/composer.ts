/**
 * The comment box: which one it is, whether it has text, and putting a draft into it.
 *
 * Text goes in with `execCommand("insertText")`, so the editor sees it as typed text and its own undo
 * works. Luddy presses no key and no button, and opens no box (R-008). What the box then holds is
 * compared with what it should hold, because an editor can refuse or change text (R-007).
 */
import type { ComposerState, InsertMode, InsertResult, Target } from "../../domain/page-adapter";
import {
  activeElement,
  attribute,
  contains,
  firstChild,
  giveFocus,
  insertAsTyped,
  isConnected,
  nextSibling,
  tagName,
  textLength,
  textStart,
  valueOf,
} from "./dom";
import { editorsOf, isStillPost, isStillReply } from "./find-posts";
import { commentAround } from "./signals";

const NODES_MAX_COUNT = 20_000;
const CHARS_MAX_COUNT = 100_000;
/** Editors with a model of their own can change the text a moment later. */
const SETTLE_MS = 100;
const BLOCKS = /^(?:p|div|li|ul|ol|blockquote|pre|h[1-6])$/;
const WITHOUT_WIDTH = /[\u200b\u2060\ufeff]/g;

type Step = Readonly<{ node: Node }> | "end of block";
/** What stands for a picture, such as an emoji without a text of its own. */
const PICTURE = "\ufffc";

/**
 * The words of an editor, with a line for each block and each break. A break at the end of a block
 * only keeps its line open. Null if there is too much to compare.
 */
export function editorText(box: Element): string | null {
  if (box instanceof HTMLTextAreaElement) return valueOf(box);
  const lines: string[] = [];
  let line: string | null = null;
  const endBlock = () => {
    if (line !== null) lines.push(line.replace(/\n$/, ""));
    line = null;
  };
  const steps: Step[] = [{ node: box }];
  let [nodesLeft, charsLeft] = [NODES_MAX_COUNT, CHARS_MAX_COUNT];
  for (let step = steps.pop(); step; step = steps.pop()) {
    if (step === "end of block") {
      endBlock();
      continue;
    }
    const { node } = step;
    const next = node === box ? null : nextSibling(node);
    if (next) steps.push({ node: next });
    if ((nodesLeft -= 1) < 0 || charsLeft < 0) return null;
    if (node instanceof Text) {
      charsLeft -= textLength(node);
      if (textLength(node) > 0) line = (line ?? "") + textStart(node, CHARS_MAX_COUNT);
    } else if (node instanceof Element) {
      const name = tagName(node);
      if (name === "br") line = `${line ?? ""}\n`;
      if (name === "img") line = (line ?? "") + (attribute(node, "alt") || PICTURE);
      if (BLOCKS.test(name)) {
        endBlock();
        steps.push("end of block");
      }
      const child = firstChild(node);
      if (child) steps.push({ node: child });
    }
  }
  endBlock();
  return lines.join("\n").replaceAll("\u00a0", " ");
}

/** Editors add spaces and lines at the end, and characters that nobody sees. */
const comparable = (text: string) =>
  text.replaceAll("\u00a0", " ").replace(WITHOUT_WIDTH, "").trimEnd();

const wordsIn = (box: Element) => {
  const text = editorText(box);
  return text === null ? null : comparable(text);
};

const stateOf = (box: Element): ComposerState =>
  box instanceof HTMLElement
    ? { state: wordsIn(box)?.trim() === "" ? "empty" : "has-text", box }
    : { state: "unclear" };

/** Looks again each time: since the target was found, the page can have changed everything. */
export function findComposer(target: Target): ComposerState {
  if (target.kind === "reply") {
    return isStillReply(target) ? stateOf(target.composer) : { state: "closed" };
  }
  const { post } = target;
  if (!isStillPost(post)) return { state: "closed" };
  const own = editorsOf(post).filter((editor) => !commentAround(post, editor));
  const [box, other] = own;
  if (!box) return { state: "closed" };
  return other ? { state: "unclear" } : stateOf(box);
}

const hasFocus = (box: Element) => {
  const active = activeElement();
  return active !== null && contains(box, active);
};

/** Selects all of the text, or sets the cursor behind it. */
function select(box: HTMLElement, isAll: boolean): void {
  if (box instanceof HTMLTextAreaElement) {
    const end = valueOf(box).length;
    box.setSelectionRange(isAll ? 0 : end, end);
    return;
  }
  const selection = getSelection();
  selection?.selectAllChildren(box);
  if (!isAll) selection?.collapseToEnd();
}

/** False if the browser or the page does not take the text. */
function type(text: string): boolean {
  try {
    return insertAsTyped(text);
  } catch {
    return false;
  }
}

const settled = () => new Promise<void>((resolve) => setTimeout(resolve, SETTLE_MS));

/** The box if text may go into it now, or why not. */
function boxFor(target: Target, mode: InsertMode): HTMLElement | InsertResult {
  const found = findComposer(target);
  if (!("box" in found)) return { ok: false, reason: found.state };
  if (mode === "fill" && found.state === "has-text") return { ok: false, reason: "has-text" };
  return found.box;
}

export async function insert(
  target: Target,
  draft: string,
  mode: InsertMode,
): Promise<InsertResult> {
  const first = boxFor(target, mode);
  if (!(first instanceof HTMLElement)) return first;
  giveFocus(first);
  // The page has run its own code now, so everything is checked again.
  const box = boxFor(target, mode);
  if (!(box instanceof HTMLElement)) return box;
  if (box !== first || !hasFocus(box)) return { ok: false, reason: "refused" };

  const before = wordsIn(box);
  if (before === null) return { ok: false, reason: "unclear" };
  const text = draft.replace(/\r\n?/g, "\n");
  const isAfter = mode === "append" && before !== "";
  select(box, mode === "replace");
  const wasTaken = type(isAfter ? `\n${text}` : text);
  await settled();

  const after = isConnected(box) ? wordsIn(box) : null;
  if (after === comparable(isAfter ? `${before}\n${text}` : text)) return { ok: true };
  return { ok: false, reason: !wasTaken || after === before ? "refused" : "changed" };
}
