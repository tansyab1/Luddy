/**
 * Readers for the two kinds of streamed answers. Both end at the event that the provider sends last,
 * and a stream that stops before it is an error, so half an answer never passes for a whole one.
 */
import { createParser } from "eventsource-parser";
import { NetworkFailure } from "./network-failure";

type Chunks = AsyncIterable<Uint8Array>;

export type SseEvent = Readonly<{ name: string | null; data: string }>;

/** Joins characters that were split between two chunks. Bytes that are no UTF-8 are an error. */
export async function* decodeText(chunks: Chunks): AsyncGenerator<string, void> {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const decode = (chunk?: Uint8Array) => {
    try {
      return decoder.decode(chunk, { stream: chunk !== undefined });
    } catch {
      throw new NetworkFailure("malformed");
    }
  };
  for await (const chunk of chunks) yield decode(chunk);
  yield decode();
}

export async function* readSse(
  chunks: Chunks,
  isLast: (event: SseEvent) => boolean,
): AsyncGenerator<SseEvent, void> {
  let waiting: SseEvent[] = [];
  const parser = createParser({
    onEvent: ({ event, data }) => {
      // Not a copy each time: one chunk can hold a hundred thousand events.
      waiting.push({ name: event ?? null, data });
    },
  });
  for await (const text of decodeText(chunks)) {
    waiting = [];
    parser.feed(text);
    for (const event of waiting) {
      yield event;
      if (isLast(event)) return;
    }
  }
  throw new NetworkFailure("incomplete");
}

/** Looks at each chunk once, however many of them one long line needs. */
async function* readLines(chunks: Chunks): AsyncGenerator<string, void> {
  let openLine: string[] = [];
  for await (const text of decodeText(chunks)) {
    const end = text.lastIndexOf("\n");
    if (end !== -1) {
      yield* (openLine.join("") + text.slice(0, end)).split("\n");
      openLine = [];
    }
    openLine.push(text.slice(end + 1));
  }
  yield openLine.join("");
}

function parseLine(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    // The error of `JSON.parse` quotes the text.
    throw new NetworkFailure("malformed");
  }
}

export async function* readNdjson(
  chunks: Chunks,
  isLast: (value: unknown) => boolean,
): AsyncGenerator<unknown, void> {
  for await (const line of readLines(chunks)) {
    if (line.trim() === "") continue;
    const value = parseLine(line);
    yield value;
    if (isLast(value)) return;
  }
  throw new NetworkFailure("incomplete");
}
