/** For models that cannot be told the shape of an answer in a field of its own. */
import type { GenerateRequest } from "../domain/provider";

const FENCED = /^\s*```(?:json)?\s*\n([\s\S]*?)\n?\s*```\s*$/i;

export const instructionsWithShape = ({ instructions, answer }: GenerateRequest): string =>
  [
    instructions,
    "Answer with one JSON object and nothing else. It must match this JSON Schema:",
    JSON.stringify(answer.schema),
  ].join("\n\n");

/** Such models like to put JSON into a code block. Anything else around it stays an error. */
export const withoutCodeBlock = (text: string): string => FENCED.exec(text)?.[1] ?? text;
