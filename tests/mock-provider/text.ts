/** How every format turns an answer into text and into events. */
import type { MockAnswer } from "./format";

const SHORTEST_PART = 12;
const MOST_PARTS = 50;

/** An answer that is cut off holds the first half of its text. */
export const textOf = ({ content, end }: MockAnswer): string => {
  const text = typeof content === "string" ? content : JSON.stringify(content);
  return end === "cut-off" ? text.slice(0, Math.floor(text.length / 2)) : text;
};

export const partsOf = (text: string): string[] => {
  const size = Math.max(SHORTEST_PART, Math.ceil(text.length / MOST_PARTS));
  return Array.from({ length: Math.ceil(text.length / size) }, (_, index) =>
    text.slice(index * size, (index + 1) * size),
  );
};

/** One server-sent event. `name` is left out by providers that do not send it. */
export const frame = (event: object, name?: string): string =>
  `${name ? `event: ${name}\n` : ""}data: ${JSON.stringify(event)}\n\n`;
