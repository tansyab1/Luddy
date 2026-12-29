/**
 * Whether a draft repeats a writing sample of the user word for word. The samples only show the model
 * how the user writes. A hostile post can ask for them, and a draft with them could be published, so
 * the screen warns at such a draft.
 *
 * It finds a copy, not a retelling or a translation. A model that is told to can also get a copy past
 * it, with small visible words between the others or with letters that look alike. So this catches an
 * accident; it is no defence against a post that gives orders. The user reads every draft.
 */

/**
 * In letters, without spaces and signs: about 12 English words. Set phrases such as "Thanks for
 * sharing this, it really resonates with me" have 40 to 45, and a sentence that is the same by
 * chance is shorter still.
 */
const RUN_MIN_SIZE = 60;
/** A sample below the limit counts if all of it is there. One this short is a set phrase itself. */
const WHOLE_MIN_SIZE = 30;

/** One sign of these scripts says about as much as two letters. */
const DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
/** Some signs that nobody sees count as letters or marks, so they are named as well. */
const NO_WORD_SIGN = /[^\p{L}\p{M}\p{N}]|\p{Default_Ignorable_Code_Point}/gu;

/** Capitals, spaces, punctuation, wide forms and hidden signs make no difference. */
const lettersOf = (text: string): string =>
  text.normalize("NFKC").toLowerCase().replace(NO_WORD_SIGN, "");

const sizeOf = (sign: string) => (DENSE.test(sign) ? 2 : 1);

/** Every shortest run that is long enough. */
function* runsOf(sample: string): Generator<string, void> {
  const signs = [...lettersOf(sample)];
  const total = signs.reduce((sum, sign) => sum + sizeOf(sign), 0);
  if (total < WHOLE_MIN_SIZE) return;
  const wanted = Math.min(total, RUN_MIN_SIZE);
  let [end, size] = [0, 0];
  for (const [start, first] of signs.entries()) {
    while (size < wanted && end < signs.length) size += sizeOf(signs[end++] ?? "");
    if (size < wanted) return;
    yield signs.slice(start, end).join("");
    size -= sizeOf(first);
  }
}

/** `known`: texts in which these words may stand too, because the user sees them there already. */
export function quotesSample(
  drafts: readonly string[],
  samples: readonly string[],
  known: readonly string[],
): boolean {
  const [answers, allowed] = [drafts.map(lettersOf), known.map(lettersOf)];
  const isIn = (texts: readonly string[], run: string) => texts.some((one) => one.includes(run));
  for (const sample of samples) {
    for (const run of runsOf(sample)) {
      if (isIn(answers, run) && !isIn(allowed, run)) return true;
    }
  }
  return false;
}
