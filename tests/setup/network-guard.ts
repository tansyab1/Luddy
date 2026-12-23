const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);
const realFetch = globalThis.fetch;

/** Lets tests reach local servers only, so no test can contact LinkedIn or a real provider. */
const guardedFetch: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (!LOOPBACK_HOSTS.has(url.hostname)) {
    throw new Error(`Tests may only use loopback: ${url.host}`);
  }
  return realFetch(input, init);
};

// Set directly, not as a stub: it then also covers module start-up and `beforeAll`,
// and Vitest puts it back after a test that stubs `fetch` itself.
globalThis.fetch = guardedFetch;
