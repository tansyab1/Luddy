/**
 * Lets the first step say that everything was deleted. It is remembered in this page only: nothing
 * may be stored after the deletion, and the address must not claim what may not be true.
 */
let isErased = false;

export const noteErased = (): void => {
  isErased = true;
};
export const wasErased = (): boolean => isErased;
export const forgetErased = (): void => {
  isErased = false;
};
