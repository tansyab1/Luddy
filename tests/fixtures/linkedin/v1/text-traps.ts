/**
 * Records every read of text, so that a test can prove that there was none. It is no part of the
 * page's structure, which is an assumption (open risk C1).
 *
 * Both functions stand alone: Playwright copies `installTextTraps` into the world of Luddy's script.
 */
type Reads = { luddyTextReads?: string[] };

export function installTextTraps(): void {
  const world = globalThis as Reads;
  if (world.luddyTextReads) return;
  const reads: string[] = [];
  world.luddyTextReads = reads;

  const trap = (owner: object | undefined, names: readonly string[], prefix = "") => {
    for (const name of names) {
      const found = owner && Object.getOwnPropertyDescriptor(owner, name);
      if (!found?.configurable) continue;
      const kind = "value" in found ? "value" : "get";
      const original = Reflect.get(found, kind) as (this: void, ...rest: unknown[]) => unknown;
      const recorded = function (this: void, ...rest: unknown[]) {
        reads.push(prefix + name);
        return original.apply(this, rest);
      };
      Object.defineProperty(owner, name, { ...found, [kind]: recorded });
    }
  };

  trap(Node.prototype, ["textContent", "nodeValue"]);
  trap(CharacterData.prototype, ["data", "substringData"]);
  trap(Text.prototype, ["wholeText"]);
  trap(HTMLElement.prototype, ["innerText", "outerText"]);
  trap(Element.prototype, ["innerHTML", "outerHTML", "getHTML"]);
  trap(HTMLTextAreaElement.prototype, ["value", "defaultValue"]);
  trap(HTMLInputElement.prototype, ["value", "defaultValue"]);
  trap(Range.prototype, ["toString"], "Range.");
  trap(Selection.prototype, ["toString"], "Selection.");
  trap(XMLSerializer.prototype, ["serializeToString"], "XMLSerializer.");
}

/** Empties the list and returns what was in it. */
export function takeTextReads(): string[] {
  return (globalThis as Reads).luddyTextReads?.splice(0) ?? [];
}
