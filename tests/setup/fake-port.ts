import { vi } from "vitest";

/** Two ends of a Chrome port in one process. As in Chrome, only the other end hears of a disconnect. */
export function createFakePort(sender?: chrome.runtime.MessageSender, name = "job") {
  let isOpen = true;
  const end = () => {
    const onMessage = new Set<(message: unknown) => void>();
    const onDisconnect = new Set<() => void>();
    const event = <Listener>(listeners: Set<Listener>) => ({
      addListener: (listener: Listener) => void listeners.add(listener),
      removeListener: (listener: Listener) => void listeners.delete(listener),
    });
    return { onMessage, onDisconnect, event };
  };
  const [near, far] = [end(), end()];
  const portOf = (own: typeof near, other: typeof near) => ({
    name,
    ...(sender ? { sender } : {}),
    onMessage: own.event(own.onMessage),
    onDisconnect: own.event(own.onDisconnect),
    postMessage: vi.fn((message: unknown) => {
      if (!isOpen) throw new Error("Attempting to use a disconnected port object");
      for (const listener of [...other.onMessage]) listener(structuredClone(message));
    }),
    disconnect: vi.fn(() => {
      if (!isOpen) return;
      isOpen = false;
      for (const listener of [...other.onDisconnect]) listener();
    }),
  });
  return {
    worker: portOf(near, far) as unknown as chrome.runtime.Port,
    screen: portOf(far, near) as unknown as chrome.runtime.Port,
  };
}
