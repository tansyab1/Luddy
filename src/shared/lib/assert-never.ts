/** Marks a branch that must be unreachable. The compiler rejects the call if a case is missing. */
export function assertNever(value: never): never {
  throw new Error(`Unhandled value: ${JSON.stringify(value)}`);
}
