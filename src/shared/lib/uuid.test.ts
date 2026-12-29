import { describe, expect, it } from "vitest";
import { isUuid } from "./uuid";

describe("isUuid", () => {
  it("accepts what crypto.randomUUID makes", () => {
    expect(isUuid(crypto.randomUUID())).toBe(true);
  });

  it.each(["", "request-1", "made-up-text-with-dashes", `${crypto.randomUUID()} and more`])(
    "rejects %j",
    (value) => {
      expect(isUuid(value)).toBe(false);
    },
  );
});
