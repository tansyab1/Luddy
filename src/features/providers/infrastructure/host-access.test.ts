import { afterEach, describe, expect, it, vi } from "vitest";
import { removeAccess, removeAllAccess } from "./host-access";

const ORIGIN = "https://a.invalid:8443";
const PATTERN = `${ORIGIN}/*`;
const stubChrome = (has: boolean, isRemoved: boolean, required: string[] | undefined = []) => {
  const remove = vi.fn(() => Promise.resolve(isRemoved));
  vi.stubGlobal("chrome", {
    permissions: { contains: () => Promise.resolve(has), remove },
    runtime: { getManifest: () => ({ host_permissions: required }) },
  });
  return remove;
};
afterEach(() => vi.unstubAllGlobals());

describe("taking the access to a host back", () => {
  it("asks Chrome for exactly this origin", async () => {
    const remove = stubChrome(true, true, undefined);
    await removeAccess(ORIGIN);

    expect(remove).toHaveBeenCalledExactlyOnceWith({ origins: [PATTERN] });
  });

  it("does nothing if there is no access, or if it belongs to the extension itself", async () => {
    const none = stubChrome(false, true);
    await removeAccess(ORIGIN);
    expect(none).not.toHaveBeenCalled();

    for (const pattern of [PATTERN, "https://a.invalid/*", "https://*/*"]) {
      const required = stubChrome(true, true, [pattern]);
      await removeAccess(ORIGIN);
      expect(required).not.toHaveBeenCalled();
    }
  });

  it("fails if Chrome keeps the access", async () => {
    stubChrome(true, false);

    await expect(removeAccess(ORIGIN)).rejects.toMatchObject({
      error: { code: "E9", reason: "access_kept" },
    });
  });
});

describe("taking every access back", () => {
  const stub = (origins: string[] | undefined, required: string[], isRemoved = true) => {
    const remove = vi.fn(() => Promise.resolve(isRemoved));
    vi.stubGlobal("chrome", {
      permissions: { getAll: () => Promise.resolve({ origins }), remove },
      runtime: { getManifest: () => ({ host_permissions: required }) },
    });
    return remove;
  };

  it("gives up each one that the user has given, and none that the extension needs", async () => {
    const given = ["https://www.linkedin.com/*", "http://localhost:11434/*"];
    const remove = stub([...given, "https://needed.invalid/*"], ["https://needed.invalid/*"]);
    await removeAllAccess();
    expect(remove.mock.calls).toEqual(given.map((origin) => [{ origins: [origin] }]));
  });

  it("does nothing without any", async () => {
    const remove = stub(undefined, []);
    await removeAllAccess();
    expect(remove).not.toHaveBeenCalled();
  });

  it("fails if Chrome keeps one", async () => {
    stub(["https://a.invalid/*"], [], false);
    await expect(removeAllAccess()).rejects.toMatchObject({ error: { reason: "access_kept" } });
  });
});
