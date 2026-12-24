/** What the worker uses of Chrome for in-page mode, for tests of its other parts. */
const event = { addListener: () => undefined };

export const accessEvents = { onAdded: event, onRemoved: event };
export const noScripts = {
  getRegisteredContentScripts: () => Promise.resolve([]),
  registerContentScripts: () => Promise.resolve(),
  unregisterContentScripts: () => Promise.resolve(),
};
