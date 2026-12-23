import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

describe("network guard in tests", () => {
  let server: Server;
  let port: number;

  beforeAll(async () => {
    server = createServer((_request, response) => response.end("ok"));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  // Only names and addresses reserved for documentation (RFC 6761, RFC 5737): if the guard
  // is missing, these requests still cannot reach a real host.
  it.each([
    "https://provider.invalid/",
    "http://127.0.0.1.provider.invalid/",
    "http://localhost.provider.invalid/",
    "http://192.0.2.1/",
  ])("refuses %s before any request is made", async (url) => {
    await expect(fetch(url)).rejects.toThrow(`Tests may only use loopback: ${new URL(url).host}`);
  });

  it("refuses a Request object for another host", async () => {
    const request = new Request("https://provider.invalid/path");

    await expect(fetch(request)).rejects.toThrow("Tests may only use loopback: provider.invalid");
  });

  it("lets a loopback request through", async () => {
    const response = await fetch(`http://127.0.0.1:${port}/`);

    expect(await response.text()).toBe("ok");
  });
});
