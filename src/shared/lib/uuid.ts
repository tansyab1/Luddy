/** What `crypto.randomUUID()` returns. Used where an ID is allowed and any other text is not. */
export type Uuid = ReturnType<typeof crypto.randomUUID>;

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

export const isUuid = (value: string): value is Uuid => UUID.test(value);
