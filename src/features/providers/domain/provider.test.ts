import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AppFailure } from "@/shared/messaging/errors";
import { answerFormat, readAnswer } from "./provider";

const schema = z.strictObject({ text: z.string().max(5) });

describe("answerFormat", () => {
  it("gives the provider the same schema that checks the answer", () => {
    const format = answerFormat("made_up", schema);

    expect(format.name).toBe("made_up");
    expect(format.schema).toMatchObject({
      type: "object",
      properties: { text: { type: "string", maxLength: 5 } },
      required: ["text"],
      additionalProperties: false,
    });
    expect(format.schema).not.toHaveProperty("$schema");
  });
});

describe("readAnswer", () => {
  it("gives the checked value", () => {
    expect(readAnswer("openai", '{"text":"fine"}', schema)).toEqual({ text: "fine" });
  });

  it.each([
    ["no JSON", "made-up private text", "not_json"],
    ["a cut JSON", '{"text":"fi', "not_json"],
    ["another shape", '{"other":"made-up private text"}', "wrong_shape"],
    ["a value over its limit", '{"text":"too long"}', "wrong_shape"],
  ])("%s is E9 and quotes nothing", (_name, text, reason) => {
    const read = () => readAnswer("openai", text, schema);

    expect(read).toThrow(new AppFailure({ code: "E9", reason, provider: "openai" }));
  });
});
