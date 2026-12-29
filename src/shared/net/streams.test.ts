import { describe, expect, it } from "vitest";
import { NetworkFailure } from "./network-failure";
import { readNdjson, readSse } from "./streams";

const TEXT = "Ünï مرحبا 你好 👩🏽‍💻";
const bytes = (text: string) => new TextEncoder().encode(text);

/** Hands out `text` in parts of `size` bytes, so that characters are split. */
async function* inParts(text: string, size: number) {
  const all = bytes(text);
  for (let start = 0; start < all.length; start += size) {
    yield await Promise.resolve(all.slice(start, start + size));
  }
}
async function* raw(...parts: number[][]) {
  for (const part of parts) yield await Promise.resolve(new Uint8Array(part));
}
const collect = async <T>(items: AsyncIterable<T>) => {
  const found: T[] = [];
  for await (const item of items) found.push(item);
  return found;
};
const failureOf = async (items: AsyncIterable<unknown>) => {
  const error: unknown = await collect(items).catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(NetworkFailure);
  return error as NetworkFailure;
};

describe("readSse", () => {
  const isLast = ({ data }: { data: string }) => data === "[DONE]";
  const STREAM = `: a comment\r\n\r\nevent: delta\r\ndata: {"text":"${TEXT}"}\r\n\r\ndata: one\ndata: two\n\ndata: [DONE]\n\n`;
  const EVENTS = [
    { name: "delta", data: `{"text":"${TEXT}"}` },
    { name: null, data: "one\ntwo" },
    { name: null, data: "[DONE]" },
  ];

  it.each([1, 2, 3, 7, 1_000])("reads events that arrive in parts of %i bytes", async (size) => {
    expect(await collect(readSse(inParts(STREAM, size), isLast))).toEqual(EVENTS);
  });

  it("stops at the last event and closes the source", async () => {
    let isClosed = false;
    async function* source() {
      try {
        yield* inParts(`${STREAM}data: more\n\n`, 1_000);
        yield bytes("data: even more\n\n");
      } finally {
        isClosed = true;
      }
    }

    expect(await collect(readSse(source(), isLast))).toEqual(EVENTS);
    expect(isClosed).toBe(true);
  });

  it.each([
    ["without its last event", "data: one\n\n"],
    ["in the middle of the last event", "data: one\n\ndata: [DONE]"],
    ["with nothing in it", ""],
  ])("a stream that ends %s is an error", async (_name, text) => {
    expect(await failureOf(readSse(inParts(text, 5), isLast))).toMatchObject({
      reason: "incomplete",
    });
  });

  it("bytes that are no UTF-8 are an error", async () => {
    expect(await failureOf(readSse(raw([0x64, 0xff]), isLast))).toMatchObject({
      reason: "malformed",
    });
  });
});

describe("readNdjson", () => {
  const isLast = (value: unknown) => (value as { done?: boolean }).done === true;
  const STREAM = `{"text":"${TEXT}"}\r\n\n{"done":false}\n{"done":true}\n`;
  const VALUES = [{ text: TEXT }, { done: false }, { done: true }];

  it.each([1, 2, 3, 7, 1_000])("reads values that arrive in parts of %i bytes", async (size) => {
    expect(await collect(readNdjson(inParts(STREAM, size), isLast))).toEqual(VALUES);
  });

  it("the last line needs no line end", async () => {
    expect(await collect(readNdjson(inParts(STREAM.trimEnd(), 4), isLast))).toEqual(VALUES);
  });

  it("stops at the last value", async () => {
    const more = inParts(`${STREAM}not JSON\n`, 1_000);

    expect(await collect(readNdjson(more, isLast))).toEqual(VALUES);
  });

  it.each(['{"done":false}\n', '{"done":false}', ""])(
    "a stream without its last value is an error: %j",
    async (text) => {
      expect(await failureOf(readNdjson(inParts(text, 5), isLast))).toMatchObject({
        reason: "incomplete",
      });
    },
  );

  it.each(["made-up text\n", '{"text": "made-up'])(
    "a line that is no JSON is an error that does not quote it: %j",
    async (text) => {
      const failure = await failureOf(readNdjson(inParts(text, 5), isLast));

      expect(failure.reason).toBe("malformed");
      expect(`${failure.message} ${failure.stack}`).not.toContain("made-up");
      expect(failure.cause).toBeUndefined();
    },
  );

  it("a character that is cut off at the end is an error", async () => {
    expect(await failureOf(readNdjson(raw([0x22, 0xe4, 0xbd]), isLast))).toMatchObject({
      reason: "malformed",
    });
  });
});

describe("an answer of 1 MB in tiny pieces keeps the worker free", () => {
  const SIZE = 1_000_000;
  /** Quadratic code needs far more; linear code needs about a second. */
  const BUDGET_MS = 15_000;
  const PIECE_BYTES = 2;

  /** Counts processor time and not time on the clock, because the computer may be busy. */
  const costOf = async (items: AsyncIterable<unknown>) => {
    const start = process.cpuUsage();
    const { length } = await collect(items);
    const { user, system } = process.cpuUsage(start);
    return { length, ms: (user + system) / 1_000 };
  };
  const cases = {
    "many events at once": () => {
      const count = SIZE / "data:\n\n".length;
      const text = `${"data:\n\n".repeat(count)}data: [DONE]\n\n`;
      const items = readSse(inParts(text, text.length), ({ data }) => data === "[DONE]");
      return { items, length: Math.floor(count) + 1 };
    },
    "one long event": () => {
      const items = readSse(inParts(`data: ${"a".repeat(SIZE)}\n\n`, PIECE_BYTES), () => true);
      return { items, length: 1 };
    },
    "many lines at once": () => {
      const text = "1\n".repeat(SIZE / 2);
      const items = readNdjson(inParts(`${text}2\n`, SIZE * 2), (value) => value === 2);
      return { items, length: SIZE / 2 + 1 };
    },
    "one long line": () => {
      const items = readNdjson(inParts(`"${"a".repeat(SIZE)}"\n`, PIECE_BYTES), () => true);
      return { items, length: 1 };
    },
  };

  it.each(Object.entries(cases))(
    "%s",
    async (_name, start) => {
      const { items, length } = start();
      const cost = await costOf(items);

      expect(cost.length).toBe(length);
      expect(cost.ms).toBeLessThan(BUDGET_MS);
    },
    8 * BUDGET_MS,
  );
});
