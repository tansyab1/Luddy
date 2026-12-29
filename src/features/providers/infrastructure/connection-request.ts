/** The connection test, the same for every provider: one short request without any user text. */
import { z } from "zod";
import type { ProviderType } from "@/shared/messaging/errors";
import {
  answerFormat,
  type GenerateRequest,
  type ModelProvider,
  readAnswer,
} from "../domain/provider";

const testAnswer = z.strictObject({ ok: z.boolean() });
const TEST_REQUEST: GenerateRequest = {
  instructions: "This is a connection test. Answer with ok set to true.",
  input: "Test",
  answer: answerFormat("connection_test", testAnswer),
};

/** An answer that does not have the shape that was asked for fails the test too. */
export const testWith =
  (provider: ProviderType, generate: ModelProvider["generate"]): ModelProvider["test"] =>
  async (context) => {
    const { text } = await generate(TEST_REQUEST, context);
    readAnswer(provider, text, testAnswer);
    return {};
  };
