/** The only hosts that exist for a browser under test. All of them are servers on this computer. */
import type { LinkedInFixture } from "../../fixtures/linkedin/server";
import type { MockProvider } from "../../mock-provider/server";

export const LINKEDIN_ORIGIN = "https://www.linkedin.com";

export const PROVIDER_ORIGINS = [
  "https://api.openai.com",
  "https://api.anthropic.com",
  "https://generativelanguage.googleapis.com",
  "https://api.tavily.com",
] as const;

/** Where Ollama listens by default. A real one on this computer must never be asked. */
export const OLLAMA_ORIGIN = "http://127.0.0.1:11434";
export const OLLAMA_ORIGINS = [OLLAMA_ORIGIN, "http://localhost:11434"];

type Servers = Readonly<{
  linkedin: LinkedInFixture;
  provider: MockProvider;
  /** WXT's server on this computer, for a development build only. */
  devServer?: string;
}>;

const portOf = (origin: string) => {
  const { protocol, port } = new URL(origin);
  return port || (protocol === "https:" ? "443" : "80");
};

/**
 * For Chrome's `--host-resolver-rules`. The first rule that fits is used, and the last one takes
 * everything else away: names, IP addresses and other servers on this computer.
 */
export function hostRules({ linkedin, provider, devServer }: Servers): string {
  const map = (origins: readonly string[], port: string | number) =>
    origins.map((origin) => `MAP ${new URL(origin).hostname}:${portOf(origin)} 127.0.0.1:${port}`);
  const httpPort = portOf(provider.httpOrigin);
  return [
    ...map([LINKEDIN_ORIGIN], linkedin.port),
    ...map(PROVIDER_ORIGINS, provider.httpsPort ?? 0),
    ...map([...OLLAMA_ORIGINS, provider.httpOrigin], httpPort),
    ...(devServer ? [`MAP ${new URL(devServer).host} ${new URL(devServer).host}`] : []),
    "MAP * ~NOTFOUND",
  ].join(", ");
}

/** What a browser under test may ask for. Pages of the extension itself are not network requests. */
export function isExpected(url: string, provider: MockProvider): boolean {
  const { origin, protocol } = new URL(url);
  if (!/^(https?|wss?):$/.test(protocol)) return true;
  const known = [LINKEDIN_ORIGIN, ...PROVIDER_ORIGINS, ...OLLAMA_ORIGINS, provider.httpOrigin];
  return known.includes(origin);
}
