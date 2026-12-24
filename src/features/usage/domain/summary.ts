/**
 * The usage summary that a user can save as a file (FR-26). Every field is named here, and every
 * word comes from a closed list, so nothing else that is stored can get into the file.
 */
import type { StoredData } from "@/shared/messaging/contracts";
import { ERROR_CODES, POLICY_REASONS } from "@/shared/messaging/errors";

type Counted = Pick<StoredData, "usage" | "activatedWithin24h">;
type Count = StoredData["usage"][number];

const OUTCOMES: ReadonlySet<string> = new Set([
  ...["completed", "cancelled"],
  ...ERROR_CODES.map((code) => code.toLowerCase()),
  ...POLICY_REASONS,
]);

/** With a space between the fields, so that a long line wraps there and not inside a word. */
function lineOf({ date, event, providerType, outcome, count }: Count): string {
  const known = OUTCOMES.has(outcome) ? outcome : "other";
  const fields = { date, event, provider: providerType, outcome: known, count };
  const words = Object.entries(fields).map(
    ([name, value]) => `"${name}": ${JSON.stringify(value)}`,
  );
  return `    { ${words.join(", ")} }`;
}

/** Dates are ISO days, so the lines of a day stand together and the days follow each other. */
const inOrder = (first: string, second: string) => (first < second ? -1 : 1);

/**
 * The text of the file, which is also the text of the preview. JSON with one line for each count.
 * Null: nothing was counted. The installation is left out, because its date is the day of the
 * install, which is never exported (RS-14).
 */
export function summaryOf({ usage, activatedWithin24h }: Counted): string | null {
  const lines = usage.filter(({ event }) => event !== "installed").map(lineOf);
  if (lines.length === 0) return null;
  const counts = lines.toSorted(inOrder).join(",\n");
  return `{
  "activated_within_24h": "${activatedWithin24h}",
  "counts": [
${counts}
  ]
}
`;
}
