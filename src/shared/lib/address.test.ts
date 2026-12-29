import { describe, expect, it, vi } from "vitest";
import { isMessagingPath, parseAddress } from "./address";

describe("isMessagingPath", () => {
  it.each([
    "/messaging",
    "/messaging/",
    "/messaging/thread/1/",
    "/Messaging/thread/1",
    "/%6Dessaging/thread/1",
    "//messaging",
    "/sales/inbox",
    "/sales/inbox/1",
    "/talent/inbox/2",
    "/talent%2Finbox",
    "/fr/messaging/",
    "/m/messaging",
    "/posts/messaging",
    "/talent/profile/inbox",
    "/recruiter/inbox",
    "/Recruiter/INBOX/3",
    "/messaging;x",
    "/messaging;x=1/thread/1",
    "/messaging%3Bx",
    "/sales/inbox;x",
    "/sales/chat",
    "/sales/chat/2-made-up",
    "/Sales/Chat/1",
    "/sales;x=1/chat;y",
    "/sales//chat",
    "/sales%2Fchat/1",
    "/mynetwork/",
    "/fr/mynetwork/grow/",
    "/preload/custom-invite/",
    "/mynetwork/invitation-manager/",
    "/mynetwork/invitation-manager/received/",
    "/mynetwork/invitation-manager;x",
    // Still encoded after one decoding: what the server makes of it is not known.
    "/%256Dessaging",
    "/feed/%252e",
    // It cannot be decoded, so it is treated as private.
    "/feed/%E0%A4%A",
  ])("%s is private", (path) => {
    expect(isMessagingPath(path)).toBe(true);
  });

  it.each([
    "/",
    "/feed/",
    "/messaging-tips",
    "/fr/messaging-tips/",
    "/posts/about-messaging",
    "/messagings",
    "/feed;messaging",
    "/in/50%25-made-up",
    "/sales",
    "/sales/inboxes",
    "/sales/chats",
    "/sales/home/chat",
    "/presales/chat",
    "/company/chat",
    "/mynetworks",
    "/preload/",
    "/talent/home",
    "/in/made-up-person/",
  ])("%s is not", (path) => {
    expect(isMessagingPath(path)).toBe(false);
  });
});

describe("parseAddress", () => {
  it("gives the parts of an address, or null", () => {
    expect(parseAddress("https://api.openai.invalid/v1")?.origin).toBe(
      "https://api.openai.invalid",
    );
    expect(parseAddress("not an address")).toBeNull();
    expect(parseAddress(undefined)).toBeNull();
  });

  it("works in Chrome 116, which has no URL.canParse", () => {
    vi.spyOn(URL, "canParse").mockImplementation(() => {
      throw new TypeError("URL.canParse is not a function");
    });

    expect(parseAddress("https://api.openai.invalid/")?.pathname).toBe("/");
  });
});
