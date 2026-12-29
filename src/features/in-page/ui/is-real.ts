/** Whether the browser itself has made the event, because of something that the user did (SR-4). */
export const isReal = (event: Event): boolean => event.isTrusted;
