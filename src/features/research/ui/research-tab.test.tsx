/** T-051: what SP2 shows. How a run goes is in `research-run.test.tsx`. */
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Destination } from "@/shared/messaging/contracts";
import {
  button,
  field,
  prepareDraftTab,
  press,
  source,
  user,
  writeText,
} from "../../../../tests/setup/draft-tab";
import {
  claimsOnly,
  CLAIMS,
  h3s,
  h4s,
  NATIVE,
  NO_SEARCH,
  opened,
  pageWith,
  searchResult,
  showResearch,
  TAVILY,
  workspaceOf,
} from "../../../../tests/setup/research-tab";

const build = vi.hoisted(() => ({ services: [] as object[] }));
vi.mock("../domain/search-service", async (load) => ({
  ...(await load<object>()),
  get SERVICE_DESCRIPTIONS() {
    return build.services;
  },
}));
const tavily = {
  ...{ id: "tavily", label: "Tavily", origin: "https://api.tavily.com" },
  ...{ pricingUrl: "https://prices.invalid/", dataNotice: "A made-up notice about data." },
};

const VERDICT_WORDS = /supported|disputed|mixed|insufficient|conclusive|settles/i;
const show = showResearch;
const entry = (name: string) => {
  const item = screen.getByRole("heading", { level: 4, name }).closest("li");
  if (!item) throw new Error(`${name} is not in a list`);
  return within(item);
};
const gemini: Destination = {
  ...{ destinationId: "shown", providerLabel: "Google Gemini", model: "model-g" },
  ...{
    draftText: "Sends to Gemini.",
    researchText: "Sends to Gemini. Claims only.",
    icon: "cloud",
  },
} as const;

beforeEach(() => {
  prepareDraftTab();
  build.services = [tavily];
});

describe("before a text was researched", () => {
  it("says what to do, and leaves out LinkedIn's page in side-panel-only mode", () => {
    show();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Research");
    expect(screen.getByText("Check a post")).toBeTruthy();
    expect(screen.getByText("Select or paste a post's text here.")).toBeTruthy();
    expect(field("Post text").value).toBe("");
    expect(screen.getByText(/^Public posts and comments only\./)).toBeTruthy();
  });

  it("names LinkedIn's page in in-page mode", () => {
    show({ mode: "in-page" });

    expect(
      screen.getByText(
        "Choose Research this post on a LinkedIn post, or select or paste its text here.",
      ),
    ).toBeTruthy();
  });

  it("has the destination line directly above the button, which refers to it and to the note", () => {
    show();
    const line = screen.getByText("Sends to OpenAI, model-a, including its web search.");
    const start = button("Research this text");
    const ids = start.getAttribute("aria-describedby")?.split(" ") ?? [];

    expect(ids).toContain(line.id);
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toContainEqual(
      expect.stringMatching(/^Public posts and comments only\./),
    );
    expect(line.compareDocumentPosition(start)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("holds the text that was typed for a draft, and the comment if there is no post", () => {
    show({
      incoming: {
        ...{ incomingId: "in-1", tab: "research" },
        source: source({ text: "", target: { role: "Commenter 1", text: "The comment." } }),
      },
    });

    expect(field("Comment text").value).toBe("The comment.");
    expect(screen.queryByLabelText("Post text")).toBeNull();
  });

  it("asks before other text replaces what was typed, and then goes on with the choice (M1)", async () => {
    const { change } = show();
    await user.type(field("Post text"), "My words.");
    const ofCard = source({ origin: "page", text: "The post of the card." });
    await change({ incoming: { incomingId: "in-2", tab: "research", source: ofCard } });
    expect(field("Post text").value).toBe("My words.");
    await press("Use new text");
    expect(field("Post text").value).toBe("The post of the card.");
    expect(document.activeElement).toBe(field("Post text"));
  });

  it("asks for a text, and sends nothing without one", async () => {
    show();
    await press("Research this text");

    expect(screen.getByText("Add the post text first.")).toBeTruthy();
    expect(document.activeElement).toBe(field("Post text"));
  });

  it("is off beside private messages", () => {
    show({ page: "messaging" });

    expect(screen.getByText("Luddy is off on LinkedIn pages with private messages.")).toBeTruthy();
    expect(button("Research this text").getAttribute("aria-disabled")).toBe("true");
  });
});

describe("the results of a search", () => {
  it("about an earlier text name that text, and stay beside the new one (M3)", () => {
    const [source, researchSource] = [
      { ...workspaceOf(null).source, text: "The post of the drafts." },
      { ...workspaceOf(null).source, text: "The post that was checked." },
    ];
    show({ workspace: workspaceOf(searchResult(), { source, researchSource }) });

    expect(field("Post text").value).toBe("The post of the drafts.");
    expect(screen.getByText("Results for “The post that was checked.”")).toBeDefined();
    expect(button("Research this text")).toBeDefined();
  });

  it("have the headings of the accessibility plan, and count the claims in words", () => {
    show({ workspace: workspaceOf(searchResult()) });

    expect(h3s()).toEqual(["Summary", "Claims", "Opinions, not checked"]);
    expect(h4s()).toEqual([
      "Claim 1: Supported",
      "Claim 2: Disputed",
      "Claim 3: Mixed evidence",
      "Claim 4: Insufficient evidence",
      "Claim 5: Insufficient evidence",
      "Claim 6: Not checked",
    ]);
    expect(
      screen.getByText(
        "6 claims: 1 supported, 1 disputed, 1 mixed evidence, 2 insufficient evidence, 1 not checked",
      ),
    ).toBeTruthy();
    expect(screen.getByText("The post compares teams.")).toBeTruthy();
    expect(screen.getByText("Handovers are the real problem.")).toBeTruthy();
    expect(
      screen.getByText("AI can be wrong. Open the sources before you rely on this."),
    ).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("A stored post.")).toBeTruthy();
  });

  it("have no score and no verdict on the post", () => {
    show({ workspace: workspaceOf(searchResult()) });

    expect(document.body.textContent).not.toMatch(/score|overall|%|out of|trustworth|\/\s?6/i);
  });

  it("show each status with its own icon and with words, and all in the same size", () => {
    show({ workspace: workspaceOf(searchResult()) });
    const headings = screen.getAllByRole("heading", { level: 4 });
    const icons = headings.map((one) => one.querySelector("svg")?.getAttribute("class") ?? "");
    const shape = (classes: string) => /lucide-[a-z-]+/.exec(classes)?.[0];

    expect(icons.map(shape)).toEqual([
      "lucide-check",
      "lucide-x",
      "lucide-diff",
      ...Array.from({ length: 2 }, () => expect.stringMatching(/question/) as string),
      "lucide-circle-dashed",
    ]);
    const sizeOf = (element: Element) =>
      (element.getAttribute("class") ?? "").replace(/text-verdict-\w+/, "");
    expect(new Set(headings.map(sizeOf)).size).toBe(1);
  });

  it("show the claim, the reason and every source without a click", () => {
    show({ workspace: workspaceOf(searchResult()) });
    const one = entry("Claim 1: Supported");

    expect(one.getByText("The claim one.").getAttribute("dir")).toBe("auto");
    expect(one.getByText("The report gives the same number.")).toBeTruthy();
    const links = one.getAllByRole<HTMLAnchorElement>("link");
    expect(links.map(({ href, target, rel }) => [href, target, rel])).toEqual([
      ["https://news.example/s1", "_blank", "noopener noreferrer"],
      ["https://news.example/s2", "_blank", "noopener noreferrer"],
    ]);
    expect(links[0]?.textContent).toBe("Title of s1 (opens in new tab)");
    expect(one.getAllByText("news.example")).toHaveLength(2);
    expect(one.getByText("Apr 30, 2025")).toBeTruthy();
    expect(one.getByText("date not shown")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /source/i })).toBeNull();
  });

  it("say what insufficient evidence means, show the pages and give a query to copy", async () => {
    show({ workspace: workspaceOf(searchResult()) });
    const some = entry("Claim 4: Insufficient evidence");
    const none = entry("Claim 5: Insufficient evidence");
    const words =
      "The search found nothing that settles this claim. That does not mean it is false.";

    expect(some.getByText(words)).toBeTruthy();
    expect(some.getByText("Read but not conclusive")).toBeTruthy();
    expect(some.getAllByRole("link")).toHaveLength(1);
    expect(none.queryByText("Read but not conclusive")).toBeNull();
    expect(none.getByText("Search it yourself")).toBeTruthy();
    none.getByRole("button", { name: "Copy query" }).click();
    expect(await none.findByText("Copied.")).toBeTruthy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith("search words for five");
  });

  it("select the query if copying does not work", async () => {
    writeText.mockRejectedValue(new Error("made up"));
    show({ workspace: workspaceOf(searchResult()) });
    const none = entry("Claim 5: Insufficient evidence");
    none.getByRole("button", { name: "Copy query" }).click();

    expect(await none.findByText(/^Copying did not work\./)).toBeTruthy();
    expect(document.getSelection()?.toString()).toBe("search words for five");
  });

  it("say it if the words come from a model's summary of the pages", () => {
    const { supported, disputed } = CLAIMS;
    show({
      workspace: workspaceOf(searchResult([{ ...supported, summarisedBy: "openai" }, disputed])),
    });
    const note = "Based on OpenAI's summary of these pages. Open a source to check.";

    expect(entry("Claim 1: Supported").getByText(note)).toBeTruthy();
    expect(entry("Claim 2: Disputed").queryByText(note)).toBeNull();
  });

  it.each([
    [{ aiRequests: 11, searches: 6 }, "This check used 11 AI requests and 6 searches."],
    [{ aiRequests: 1, searches: 0 }, "This check used 1 AI request and no search."],
    [{ aiRequests: 2, searches: 1 }, "This check used 2 AI requests and 1 search."],
    [{ aiRequests: 3, searches: null }, "This check used 3 AI requests, including web searches."],
  ])("say what the check used: %o", (usage, words) => {
    show({ workspace: workspaceOf(searchResult(undefined, { usage })) });

    expect(screen.getByText(words)).toBeTruthy();
  });

  it("say that there is nothing to check, and still show the summary and the opinions", () => {
    show({ workspace: workspaceOf(searchResult([])) });

    expect(screen.getByText("No checkable claims in this text.")).toBeTruthy();
    expect(h3s()).toEqual(["Summary", "Claims", "Opinions, not checked"]);
    expect(h4s()).toEqual([]);
    expect(screen.queryByText(/^AI can be wrong/)).toBeNull();
  });

  it("leave out the opinions if there are none, and say if only a part was read", () => {
    show({ workspace: workspaceOf(searchResult([], { opinions: [], inputShortened: true })) });

    expect(h3s()).toEqual(["Summary", "Claims"]);
    expect(screen.getByText("Using visible text only.")).toBeTruthy();
  });

  it("name their text while another one is being entered", async () => {
    show({ workspace: workspaceOf(searchResult()) });
    await user.click(screen.getAllByRole("button", { name: "Change" })[0] as HTMLElement);

    expect(document.activeElement).toBe(field("Post text"));
    expect(button("Research this text")).toBeTruthy();
    expect(screen.getByText("Results for “A stored post.”")).toBeTruthy();
    expect(h3s()).toHaveLength(3);
  });
});

describe("claims only", () => {
  it("hold no word of a verdict, no reason and no source (AC-015a)", () => {
    show({ search: NO_SEARCH, destination: gemini, workspace: workspaceOf(claimsOnly()) });

    expect(h4s()).toEqual(["Claim 1: Not verified", "Claim 2: Not verified"]);
    expect(screen.getByText("Claims only.")).toBeTruthy();
    expect(
      screen.getByText(
        "Luddy has no search source, so it cannot check these. A model's memory is not evidence.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("2 claims, not verified")).toBeTruthy();
    const one = entry("Claim 1: Not verified");
    expect(one.getByText("Suggested search")).toBeTruthy();
    expect(one.getByText("search words for one")).toBeTruthy();
    expect(one.getByRole("button", { name: "Copy query" })).toBeTruthy();
    expect(screen.queryAllByRole("link")).toEqual([]);
    expect(document.body.textContent).not.toMatch(VERDICT_WORDS);
  });

  it.each([
    ["the build has a search service", [tavily], gemini, "Add a search source", "search"],
    ["the provider has a search", [], undefined, "Add a search source", "search"],
    ["there is no other source", [], gemini, "Switch provider", "providers"],
  ])("lead on if %s (AC-030a)", async (_name, services, place, label, route) => {
    build.services = services;
    show({
      search: NO_SEARCH,
      ...(place && { destination: place }),
      workspace: workspaceOf(claimsOnly()),
    });
    const other = label === "Switch provider" ? "Add a search source" : "Switch provider";
    expect(screen.queryByRole("button", { name: other })).toBeNull();
    await press(label);

    expect(opened).toEqual([route]);
    if (services.length === 0) expect(document.body.textContent).not.toMatch(/tavily/i);
  });

  it("do not say that there is no source if the user chose no search", () => {
    show({ search: TAVILY, workspace: workspaceOf(claimsOnly()) });

    expect(document.body.textContent).toContain(
      "No search ran, so Luddy has not checked these. A model's memory is not evidence.",
    );
    expect(screen.queryByRole("button", { name: "Add a search source" })).toBeNull();
  });

  it("say it if the search did not work", () => {
    show({ search: NATIVE, workspace: workspaceOf(claimsOnly({ searchFailed: true })) });

    expect(screen.getByText("Search is unavailable. Showing claims only.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(VERDICT_WORDS);
  });
});

describe("hostile sources", () => {
  const { supported } = CLAIMS;
  const showSource = (change: object) =>
    show({
      workspace: workspaceOf(searchResult([{ ...supported, sources: [pageWith("s1", change)] }])),
    });

  it.each([
    ["a name before the host", "https://bank.example@evil.example/login", "evil.example"],
    ["another alphabet", "https://аpple.com/", "xn--pple-43d.com"],
    ["a port", "https://news.example:8443/a", "news.example:8443"],
  ])("show the real host: %s", (_name, url, host) => {
    showSource({ url, title: "bank.example" });

    expect(entry("Claim 1: Supported").getByText(host).getAttribute("dir")).toBe("ltr");
  });

  it("show a title as text, from right to left if it is, and let it wrap", () => {
    const title = `עברית <img src=x onerror=alert(1)> ${"w".repeat(150)}`;
    showSource({ title });
    const shown = screen.getByText(title);

    expect(shown.getAttribute("dir")).toBe("auto");
    expect(shown.closest("a")?.className).toContain("wrap-anywhere");
    expect(document.querySelector("img")).toBeNull();
  });

  it.each(["javascript:alert(1)", "data:text/html,x", "chrome://settings", "not an address"])(
    "are no link with the address %s",
    (url) => {
      showSource({ url });

      expect(entry("Claim 1: Supported").queryByRole("link")).toBeNull();
      expect(screen.getByText("Title of s1")).toBeTruthy();
    },
  );
});
