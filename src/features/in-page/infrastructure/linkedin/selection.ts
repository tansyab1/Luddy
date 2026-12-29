import { visibleText } from "@/shared/lib/visible-text";
import type { Target } from "../../domain/page-adapter";
import { contains, isConnected, some } from "./dom";
import { EDITOR, isPrivate, MESSAGES } from "./signals";

const PARTS_MAX_COUNT = 300;

/**
 * What the user has marked in the public part of this post. Read once, when the user says so: never
 * watched. A selection that reaches out of the post, or over messages or a box in which somebody
 * writes, counts as none.
 */
export function readSelection({ post }: Target): string {
  const selection = document.getSelection();
  if (!selection || selection.rangeCount !== 1 || !isConnected(post)) return "";
  const range = selection.getRangeAt(0);
  const { startContainer, endContainer } = range;
  if (range.collapsed || isPrivate(post)) return "";
  const isInside = [startContainer, endContainer].every((one) => contains(post, one));
  if (!isInside) return "";
  const forbidden = some(post, `${MESSAGES},${EDITOR}`, PARTS_MAX_COUNT);
  if (forbidden.length === PARTS_MAX_COUNT) return "";
  return forbidden.some((one) => range.intersectsNode(one))
    ? ""
    : visibleText(selection.toString()).trim();
}
