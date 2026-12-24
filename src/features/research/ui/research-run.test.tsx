/** T-052: the notice before a first search, a run and its ends. */
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { CheckedClaim } from "@/shared/messaging/contracts";
import {
  answer,
  button,
  fail,
  field,
  messages,
  onStored,
  prepareDraftTab,
  press,
  requests,
  sendMessage,
  source,
  TAB,
  user,
  workspaceWith,
} from "../../../../tests/setup/draft-tab";
import {
  claimsOnly,
  CLAIMS,
  h3s,
  h4s,
  NATIVE,
  NO_SEARCH,
  opened,
  searchResult,
  showResearch,
  TAVILY,
  workspaceOf,
} from "../../../../tests/setup/research-tab";

const START = "Research this text";
const NOTICE = "Before the first search.";
const stored = workspaceOf(null);
const show = showResearch;
const status = () => screen.getByTestId("research-status").textContent;
const finish = (research = searchResult()) =>
  answer({ type: "result", result: { kind: "research", research } });
const begin = async (options: Parameters<typeof show>[0] = {}) => {
  const view = show({ workspace: stored, ...options });
  await press(START);
  return view;
};
const hasFocus = () => document.activeElement?.textContent;

beforeEach(prepareDraftTab);

describe("the notice before a first search", () => {
  const needed = { ...NATIVE, needsNotice: true };

  it("says who gets the queries and what it can cost, and sends nothing yet", async () => {
    await begin({ search: needed });

    expect(screen.getByText(NOTICE)).toBeTruthy();
    expect(
      screen.getByText(
        "Luddy will turn claims into search queries and send them to OpenAI. They may contain details from the post. Your provider or search account may charge for this.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Checking one post can take up to 11 AI requests. Five of them search the web, and each of those can run several searches that you pay for.",
      ),
    ).toBeTruthy();
    const [search, list] = [button("Search and check"), button("List claims only")];
    const sizeOf = (one: Element) => one.className.match(/min-h-\S+|px-\S+|flex-\S+/g);
    expect(sizeOf(search)).toEqual(sizeOf(list));
    expect(hasFocus()).toBe(NOTICE);
    expect(requests).toEqual([]);
    expect(sendMessage).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: START })).toBeNull();
  });

  it("says for a search service what it costs and does with the queries (RS-17, RS-18)", async () => {
    await begin({ search: { ...TAVILY, needsNotice: true } });

    expect(document.body.textContent).toContain("send them to Tavily.");
    expect(
      screen.getByText("Checking one post can take up to 6 AI requests and 5 searches."),
    ).toBeTruthy();
    expect(
      screen.getByText("Tavily's terms allow it to keep and use search queries."),
    ).toBeTruthy();
  });

  it("records the service that the user read about, and only then searches", async () => {
    await begin({ search: needed });
    let accept: (answer: object) => void = () => {};
    sendMessage.mockReturnValueOnce(new Promise((resolve) => (accept = resolve)));
    await press("Search and check");
    expect(messages("settings.accept-search-notice")).toEqual([
      { v: 1, type: "settings.accept-search-notice", service: "openai" },
    ]);
    expect(requests).toEqual([]);
    accept({ v: 1, ok: true, data: {} });

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({ kind: "research", mode: "search", tabId: TAB });
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it("does not search if the service has changed meanwhile", async () => {
    await begin({ search: needed });
    sendMessage.mockResolvedValue({
      ...{ v: 1, ok: false, error: { code: "policy", reason: "destination_changed" } },
    });
    await press("Search and check");

    expect(await screen.findByText(/^Your AI or search settings changed/)).toBeTruthy();
    expect(requests).toEqual([]);
  });

  it("lists the claims only if the user wants that, and accepts nothing", async () => {
    await begin({ search: needed });
    await press("List claims only");

    expect(requests[0]).toMatchObject({ kind: "research", mode: "claims-only" });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("does not come again once it was accepted, and not without a source", async () => {
    await begin();
    expect(requests[0]).toMatchObject({ mode: "search" });
  });

  it("does not come without a search source, which lists the claims only", async () => {
    await begin({ search: NO_SEARCH });
    expect(requests[0]).toMatchObject({ mode: "claims-only" });
  });

  it("comes if the worker finds that it was not accepted", async () => {
    await begin();
    await fail({ code: "policy", reason: "notice_needed" });

    expect(screen.getByText(NOTICE)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    await press("Search and check");
    await waitFor(() => expect(requests).toHaveLength(2));
  });
});

describe("the notice, if the search changes while it is open", () => {
  const needed = { ...NATIVE, needsNotice: true };

  it("closes when another service would get the queries, and asks again about that one", async () => {
    const view = await begin({ search: needed });
    await view.change({ workspace: stored, search: { ...TAVILY, needsNotice: true } });

    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(hasFocus()).toBe(START);
    await press(START);
    expect(screen.getByText(/send them to Tavily/)).toBeTruthy();
    expect(requests).toEqual([]);
  });

  it("closes when there is no search any more, also if the worker had asked", async () => {
    const view = await begin();
    await fail({ code: "policy", reason: "notice_needed" });
    await view.change({ workspace: stored, search: NO_SEARCH });

    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(button(START)).toBeTruthy();
  });
});

it("an old result does not come back when the tab has gone on to another text", async () => {
  const view = await begin();
  await finish();
  await view.change({ workspace: workspaceOf(searchResult()) });
  expect(h4s()).not.toEqual([]);
  await view.change({ workspace: stored });
  expect(h4s()).toEqual([]);
});

it("a stopped result shows hostile words as words", async () => {
  await begin();
  const words = '<img src=x onerror="alert(1)"><a href="https://evil.example">go</a>';
  await answer({ type: "summary", summary: words, opinions: [words], claimCount: 2 });
  const [link] = CLAIMS.supported.sources ?? [];
  await answer({ type: "claim", claim: { ...CLAIMS.supported, text: words, reason: words } });
  await press("Cancel");

  expect(screen.getByText("Stopped at claim 2 of 2.")).toBeTruthy();
  expect(document.querySelector("img")).toBeNull();
  const links = [...document.querySelectorAll("a")].map(({ href }) => href);
  expect(links.every((href) => !href.includes("evil"))).toBe(true);
  expect(link).toBeTruthy();
});

it("the reason stands on the screen if a notice that the worker asked for is refused", async () => {
  await begin();
  await fail({ code: "policy", reason: "notice_needed" });
  sendMessage.mockResolvedValue({
    ...{ v: 1, ok: false, error: { code: "policy", reason: "destination_changed" } },
  });
  await press("Search and check");

  expect(await screen.findByText(/^Your AI or search settings changed/)).toBeTruthy();
  expect(screen.queryByText(NOTICE)).toBeNull();
});

describe("a run", () => {
  it("sends the text of this tab to the destination on the screen", async () => {
    await begin();

    expect(requests).toEqual([
      {
        ...{ v: 1, requestId: requests[0]?.requestId, kind: "research", mode: "search" },
        ...{ tabId: TAB, destinationId: "shown", source: source(), isPartKnown: false },
      },
    ]);
    expect(hasFocus()).toBe("Cancel");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText(/including its web search\.$/)).toBeTruthy();
  });

  it("shows each step, and announces it once", async () => {
    await begin();
    expect(status()).toBe("Reading the text");
    await answer({ type: "progress", step: "finding-claims" });
    expect(status()).toBe("Finding claims");
    await answer({ type: "summary", summary: "It.", opinions: [], claimCount: 5 });
    expect(screen.getByText("Claim 5")).toBeTruthy();
    await answer({ type: "progress", step: "searching" });
    expect(status()).toBe("Searching for sources");
    await answer({ type: "progress", step: "comparing", done: 1, total: 5 });
    const spoken = status();
    expect(spoken).toBe("Comparing 5 claims with their sources");
    await answer({ type: "progress", step: "comparing", done: 2, total: 5 });

    expect(screen.getByText("Comparing 2 of 5")).toBeTruthy();
    expect(status()).toBe(spoken);
  });

  it("ends with the results, announces the count and moves the focus to them", async () => {
    await begin();
    await finish(searchResult([CLAIMS.supported, CLAIMS.disputed, CLAIMS.nothing]));

    expect(status()).toBe("3 claims: 1 supported, 1 disputed, 1 insufficient evidence");
    expect(hasFocus()).toBe("Summary");
    expect(h4s()).toHaveLength(3);
    expect(onStored).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: START })).toBeNull();
  });

  it("leaves the focus alone if the user has moved it", async () => {
    await begin();
    const [change] = screen.getAllByRole("button", { name: "Change" });
    change?.focus();
    await finish();

    expect(document.activeElement).toBe(change);
  });

  it("can be cancelled, keeps the claims that are finished and says where it stopped", async () => {
    await begin();
    await answer({ type: "summary", summary: "It says so.", opinions: [], claimCount: 5 });
    // They arrive in the order in which they are finished.
    await answer({ type: "claim", claim: { ...CLAIMS.disputed, text: "stored" } });
    await answer({ type: "claim", claim: { ...CLAIMS.supported, text: "A" } });
    await press("Cancel");

    expect(screen.getByText("Stopped at claim 3 of 5.")).toBeTruthy();
    expect(screen.getByText(/^Cancelled\. The provider may still charge/)).toBeTruthy();
    expect(h4s()).toEqual(["Claim 1: Supported", "Claim 2: Disputed"]);
    expect(screen.getByText("It says so.")).toBeTruthy();
    expect(hasFocus()).toBe(START);
    expect(field("Post text").value).toBe("A stored post.");
    expect(onStored).not.toHaveBeenCalled();
  });

  it("that is cancelled before anything was found shows the text again", async () => {
    await begin();
    await press("Cancel");

    expect(h3s()).toEqual([]);
    expect(screen.queryByText(/^Stopped at/)).toBeNull();
    expect(field("Post text").value).toBe("A stored post.");
  });

  it.each([
    ["E9", "The answer did not arrive in a usable form, so Luddy is not showing it.", "Try again"],
    [
      "E4",
      "OpenAI took too long to answer. Nothing was changed. Trying again may cost money.",
      "Try again",
    ],
    ["E1", /^OpenAI did not accept your key\./, "Check key"],
  ] as const)("that fails with %s shows no result and keeps the text", async (code, words, way) => {
    await begin();
    await fail({ code, reason: "made_up" });

    expect(within(screen.getByRole("alert")).getByText(words)).toBeTruthy();
    expect(field("Post text").value).toBe("A stored post.");
    expect(h3s()).toEqual([]);
    // One way to send the same request, not two.
    expect(screen.queryAllByRole("button", { name: START })).toHaveLength(
      way === "Try again" ? 0 : 1,
    );
    await press(way);
    if (way === "Try again") expect(requests).toHaveLength(2);
    else expect(opened).toEqual(["providers"]);
  });

  it("with a text that is too long leads back to it (RS-02)", async () => {
    await begin();
    await fail({ code: "E14", reason: "text_too_long" });
    await press("Edit text");

    expect(document.activeElement).toBe(field("Post text"));
  });

  it("says before it that only a part of the text fits, and tells the worker", async () => {
    await begin({ budget: { maxChars: 5, maxBytes: null } });

    expect(requests[0]).toMatchObject({ isPartKnown: true });
  });

  it("again repeats what it can cost", async () => {
    show({ workspace: workspaceOf(searchResult()) });
    const again = button("Research again");
    const described = (again.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent);

    expect(described).toEqual([
      "Sends to OpenAI, model-a, including its web search.",
      "Checking one post can take up to 11 AI requests. Five of them search the web, and each of those can run several searches that you pay for.",
    ]);
    await press("Research again");
    expect(requests[0]).toMatchObject({ kind: "research", source: source() });
  });
});

describe("one claim that was not reached", () => {
  const partial = workspaceOf(searchResult([CLAIMS.supported, CLAIMS.notChecked]));
  const checked: CheckedClaim = { ...CLAIMS.notChecked, status: "insufficient", sources: [] };
  const check = async () => {
    const view = show({ workspace: partial });
    await press("Check this claim");
    return view;
  };

  it("can be checked alone (RS-10)", async () => {
    await check();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(requests).toEqual([
      {
        ...{ v: 1, requestId: requests[0]?.requestId, kind: "check-claim", tabId: TAB },
        ...{ destinationId: "shown", researchId: "research-1", claimId: "six" },
      },
    ]);
    expect(hasFocus()).toBe("Cancel");
    expect(status()).toBe("Searching for sources");
    expect(button("Research again").getAttribute("aria-disabled")).toBe("true");
    const usage = { aiRequests: 1, searches: 1 };
    await answer({
      type: "result",
      result: { kind: "check-claim", researchId: "research-1", claim: checked, usage },
    });

    expect(h4s()).toEqual(["Claim 1: Supported", "Claim 2: Insufficient evidence"]);
    expect(hasFocus()).toBe("Claim 2: Insufficient evidence");
    expect(screen.getByText("This check used 12 AI requests and 7 searches.")).toBeTruthy();
    expect(onStored).toHaveBeenCalled();
  });

  it("is not counted twice once the stored result has it", async () => {
    const view = await check();
    const usage = { aiRequests: 1, searches: 1 };
    await answer({
      type: "result",
      result: { kind: "check-claim", researchId: "research-1", claim: checked, usage },
    });
    const next = searchResult([CLAIMS.supported, checked], {
      usage: { aiRequests: 12, searches: 7 },
    });
    await view.change({ workspace: workspaceOf(next) });

    expect(screen.getByText("This check used 12 AI requests and 7 searches.")).toBeTruthy();
  });

  it("can be cancelled, and still be checked", async () => {
    await check();
    await press("Cancel");

    expect(screen.getByText(/^Cancelled\./)).toBeTruthy();
    expect(hasFocus()).toBe("Check this claim");
  });

  it("names the search service in its error, and stands at the claim", async () => {
    show({ workspace: partial, search: TAVILY });
    await press("Check this claim");
    await fail({ code: "E3", reason: "quota", provider: "tavily" });

    const item = screen
      .getByRole("heading", { level: 4, name: "Claim 2: Not checked" })
      .closest("li");
    expect(item?.textContent).toContain("Your Tavily account has reached its limit");
    await press("Open settings");
    expect(opened).toEqual(["search"]);
  });

  it("needs the notice too", async () => {
    show({ workspace: partial, search: { ...NATIVE, needsNotice: true } });
    await press("Check this claim");
    expect(screen.getByText(NOTICE)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "List claims only" })).toBeNull();
    await press("Search and check");

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({ kind: "check-claim", claimId: "six" });
  });

  it("shows the notice if only the worker knows that it is needed", async () => {
    await check();
    await fail({ code: "policy", reason: "notice_needed" });
    expect(screen.getByText(NOTICE)).toBeTruthy();
    await press("Search and check");

    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]).toMatchObject({ kind: "check-claim", claimId: "six" });
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it("has its query instead if there is no search source any more", () => {
    show({ workspace: partial, search: NO_SEARCH });

    expect(screen.queryByRole("button", { name: "Check this claim" })).toBeNull();
    expect(screen.getByRole("button", { name: "Copy query" })).toBeTruthy();
  });
});

describe("drafts that the user has changed", () => {
  const edited = workspaceWith({ one: "My own words." });
  const QUESTION =
    "These results are for another text. The drafts that you changed will be deleted.";
  const other = async () => {
    show({ workspace: edited });
    await user.clear(field("Post text"));
    await user.type(field("Post text"), "Another post.");
    await press(START);
  };

  it("are not lost to research on another text without a question", async () => {
    await other();
    expect(screen.getByRole("group", { name: QUESTION })).toBeTruthy();
    expect(requests).toEqual([]);
    await press("Keep drafts");

    expect(screen.queryByText(QUESTION)).toBeNull();
    expect(hasFocus()).toBe(START);
    expect(requests).toEqual([]);
  });

  it("go if the user says so, and the worker hears which ones", async () => {
    await other();
    await press("Replace drafts");

    expect(requests[0]).toMatchObject({
      ...{ kind: "research", replaces: "set-0" },
      source: { text: "Another post." },
    });
  });

  it("stay beside research on their own text, so nobody is asked", async () => {
    show({ workspace: edited });
    await press(START);

    expect(requests[0]).toMatchObject({ kind: "research" });
    expect(requests[0]).not.toHaveProperty("replaces");
  });

  it("are asked about if only the worker knows of them", async () => {
    await begin();
    await fail({ code: "E9", reason: "edited_drafts" });

    expect(onStored).toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("a pasted text with signs that nobody sees (review M1)", () => {
  // The worker stores the text without them.
  const SEEN = "Information matters.";
  const PASTED = "Infor\u00admation\u200b matters.\u200e";
  const edited = workspaceWith({ one: "My own words." });
  const own = { ...edited, source: source({ text: SEEN }) };
  const ofSeen = own.draftSet && {
    ...own,
    draftSet: { ...own.draftSet, source: source({ text: SEEN }) },
  };
  const paste = async () => {
    await user.clear(field("Post text"));
    await user.click(field("Post text"));
    await user.paste(PASTED);
  };

  it("is the text of the drafts, so nobody is asked to give them up", async () => {
    show({ workspace: ofSeen });
    await paste();
    expect(field("Post text").value).toBe(PASTED);
    await press(START);

    expect(screen.queryByText(/The drafts that you changed will be deleted/)).toBeNull();
    expect(requests[0]).toMatchObject({ kind: "research", source: { text: SEEN } });
    expect(requests[0]).not.toHaveProperty("replaces");
  });

  it("is the text of its finished research, so it folds above the results", async () => {
    const view = show();
    await paste();
    await press(START);
    await finish();
    await view.change({
      workspace: workspaceOf(searchResult(), { source: source({ text: SEEN }) }),
    });

    expect(screen.queryByLabelText("Post text")).toBeNull();
  });

  it("is no text at all if it holds nothing else", async () => {
    show();
    await user.click(field("Post text"));
    await user.paste("\u200b\u00ad");
    await press(START);

    expect(requests).toEqual([]);
    expect(document.activeElement).toBe(field("Post text"));
  });

  it("is not lost if other text comes, so nobody is asked", async () => {
    const workspace = workspaceOf(null, { source: source({ text: SEEN }) });
    const view = show({ workspace });
    await paste();
    const ofCard = source({ origin: "page", text: "The post of the card." });
    await view.change({
      ...{ workspace, incoming: { incomingId: "in-2", tab: "research", source: ofCard } },
    });

    expect(screen.queryByRole("button", { name: "Use new text" })).toBeNull();
    expect(field("Post text").value).toBe("The post of the card.");
  });
});

it("a run is still there after a look at a list of claims that came from elsewhere", async () => {
  const view = await begin();
  await view.change({ workspace: workspaceOf(claimsOnly()) });

  expect(status()).toBe("Reading the text");
  expect(button("Cancel")).toBeTruthy();
});
