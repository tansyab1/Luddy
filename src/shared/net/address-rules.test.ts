import { describe, expect, it } from "vitest";
import { allowedAddress, isLoopback } from "./address-rules";

describe("addresses that Luddy may send to", () => {
  it.each([
    "https://api.openai.com/v1/responses",
    "https://provider.invalid:8443/v1?version=1",
    "https://192.0.2.1/v1",
    "http://localhost:11434/api/chat",
    "http://127.0.0.1:1234",
    "HTTP://LOCALHOST:11434/",
    // The browser itself reads this as 127.0.0.1.
    "http://127.1:11434/",
    "https://notlinkedin.com/",
    "https://linkedin.com.provider.invalid/",
  ])("%s", (address) => {
    expect(allowedAddress(address)?.href).toBe(new URL(address).href);
  });

  it.each([
    ["plain HTTP", "http://provider.invalid/v1"],
    ["HTTP to a look-alike of loopback", "http://127.0.0.1.example.com/"],
    ["HTTP to a look-alike of localhost", "http://localhost.example.com/"],
    ["HTTP to a name under localhost", "http://made-up.localhost/"],
    ["HTTP to localhost with a dot", "http://localhost./"],
    ["HTTP to another loopback address", "http://127.0.0.2/"],
    ["HTTP to every interface", "http://0.0.0.0/"],
    ["HTTP to IPv6 loopback", "http://[::1]:11434/"],
    ["HTTP to IPv4 inside IPv6", "http://[::ffff:127.0.0.1]/"],
    ["HTTP to the local network", "http://192.168.1.2:11434/"],
    ["a user name", "https://made-up@provider.invalid/"],
    ["a password", "https://:made-up@provider.invalid/"],
    ["a user name that looks like the host", "https://api.openai.com@elsewhere.invalid/"],
    ["a fragment", "https://provider.invalid/v1#part"],
    ["an empty fragment", "https://provider.invalid/v1#"],
    ["LinkedIn", "https://www.linkedin.com/voyager/api"],
    ["LinkedIn without www", "https://linkedin.com/"],
    ["LinkedIn in capitals", "https://WWW.LINKEDIN.COM/"],
    ["LinkedIn with a dot at the end", "https://www.linkedin.com./"],
    ["LinkedIn under another port", "https://api.linkedin.com:8443/"],
    ["another protocol", "ftp://localhost/"],
    ["WebSocket", "wss://provider.invalid/"],
    ["a file", "file:///etc/hosts"],
    ["a script", "javascript:void(0)"],
    ["data", "data:text/plain,made-up"],
    ["a page of an extension", "chrome-extension://abcdefghijklmnopabcdefghijklmnop/app.html"],
    ["no protocol", "provider.invalid/v1"],
    ["a path only", "/v1"],
    ["nothing", ""],
  ])("not %s", (_name, address) => {
    expect(allowedAddress(address)).toBeNull();
  });
});

describe("isLoopback", () => {
  it.each([
    ["http://localhost:11434", true],
    ["http://127.0.0.1", true],
    ["https://localhost:8443", true],
    ["https://localhost.example.com", false],
    ["https://127.0.0.1.example.com", false],
    ["https://provider.invalid", false],
  ])("%s: %s", (address, expected) => {
    expect(isLoopback(new URL(address))).toBe(expected);
  });
});
