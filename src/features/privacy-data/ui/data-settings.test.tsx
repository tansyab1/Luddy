import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ALL,
  dialog,
  heading,
  NOTHING,
  prepareDataPage,
  press,
  row,
  sent,
  tellChange,
  worker,
} from "../../../../tests/setup/data-page";
import { DataSettings } from "./data-settings";

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(
  new Date("2026-12-23T10:00:00.000Z"),
);
const show = async () => {
  render(<DataSettings />);
  await screen.findByText(/ends in 4F2A/);
};

beforeEach(prepareDataPage);

describe("what is stored (ST5)", () => {
  it("each item has its value, and its own Delete with its name", async () => {
    await show();
    expect(row("OpenAI key").getByText("Saved, ends in 4F2A")).toBeDefined();
    expect(row("Anthropic key").getByText("Forgotten when Chrome closes")).toBeDefined();
    expect(row("Search key").getByText("Tavily: saved, ends in 91C0")).toBeDefined();
    const settings = row("Provider and app settings");
    expect(settings.getByText("OpenAI, model-a, https://api.openai.com")).toBeDefined();
    expect(settings.getByText("Anthropic, model-b, https://api.anthropic.com")).toBeDefined();
    expect(settings.getByText("Side panel only")).toBeDefined();
    expect(settings.getByText("Tavily, with your own key")).toBeDefined();
    expect(row("Consent").getByText(`Agreed on ${DATE}`)).toBeDefined();
    expect(row("Consent").getByText("Search notice accepted")).toBeDefined();
    expect(row("First drafts").getByText("First drafts within 24 hours: yes")).toBeDefined();
    expect(row("Install time").getByText(/It is never exported\./)).toBeDefined();
    expect(row("Install time").getByText(/2026/)).toBeDefined();
    expect(
      await row("Voice profile").findByText(
        "Tone, expertise, language, phrases to avoid and 2 samples",
      ),
    ).toBeDefined();
    expect(row("Voice profile").getByRole("link", { name: "View" }).getAttribute("href")).toBe(
      "#/voice",
    );

    const names = screen
      .getAllByRole("button", { name: /^Delete / })
      .map((one) => one.getAttribute("aria-label"));
    expect(names.filter(Boolean)).toEqual([
      ...["Delete OpenAI key", "Delete Anthropic key", "Delete search key"],
      ...["Delete provider and app settings", "Delete voice profile", "Delete consent"],
      ...["Delete usage counts", "Delete first drafts entry", "Delete install time"],
    ]);
  });

  it("the counts are totals for each event, without a word of content", async () => {
    await show();
    const usage = row("Usage counts");
    expect(usage.getByText("Sets of drafts shown").nextSibling?.textContent).toBe("3");
    expect(usage.getByText("Requests failed or cancelled").nextSibling?.textContent).toBe("3");
    expect(usage.queryByText("Installed")).toBeNull();
  });

  it("says that posts, drafts and research are not stored", async () => {
    await show();
    expect(row("Posts, drafts and research").getByText(/^Not stored\./)).toBeDefined();
  });

  it("an empty row says so and has no Delete, and there is one row for all keys", async () => {
    worker.data = NOTHING;
    render(<DataSettings />);
    await waitFor(() => expect(screen.getAllByText("Nothing stored").length).toBe(7));
    for (const name of [
      "AI keys",
      "Search key",
      "Voice profile",
      "Consent",
      "Usage counts",
      "Install time",
    ]) {
      expect(row(name).queryByRole("button")).toBeNull();
    }
    expect(row("First drafts").getByText(/not recorded yet/)).toBeDefined();
    expect(row("First drafts").queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link", { name: "View" })).toBeNull();
  });

  it("while it loads, the names are there and nothing can be deleted", async () => {
    render(<DataSettings />);
    expect(heading("Voice profile")).toBeDefined();
    expect(screen.getByText("Loading")).toBeDefined();
    expect(screen.queryByText("Nothing stored")).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete voice profile" })).toBeNull();
    await screen.findByText(/4F2A/);
  });

  it("names what was only tried, also beside what is saved (review L1)", async () => {
    const tried = { status: "ok", keyMode: "stored" } as const;
    worker.data = {
      ...ALL,
      secrets: ALL.secrets.filter(({ id }) => id !== "provider:anthropic"),
      triedSecrets: [
        { ...tried, id: "provider:openai", last4: "9C1D" },
        { ...tried, id: "provider:anthropic", last4: "5E6F" },
        { ...tried, id: "search:tavily", last4: "0A0B" },
      ],
      settings: ALL.settings && {
        ...ALL.settings,
        triedProviders: [{ provider: "openai", model: "model-z", baseUrl: "https://a.example" }],
      },
    };
    render(<DataSettings />);

    expect(await screen.findByText("Tried, not saved: ends in 9C1D")).toBeDefined();
    expect(row("OpenAI key").getByText("Saved, ends in 4F2A")).toBeDefined();
    expect(row("Anthropic key").getByText("Tried, not saved: ends in 5E6F")).toBeDefined();
    expect(row("Anthropic key").queryByText(/^Saved/)).toBeNull();
    expect(row("Anthropic key").getByText(/^Luddy does not use it/)).toBeDefined();
    expect(row("OpenAI key").getByText(/this provider stops working/)).toBeDefined();
    expect(row("Search key").getByText(/tried, not saved: ends in 0A0B/)).toBeDefined();
    const settings = row("Provider and app settings");
    expect(settings.getByText("Tried, not saved")).toBeDefined();
    expect(settings.getByText("OpenAI, model-z, https://a.example")).toBeDefined();
    await press("Delete Anthropic key");
    await userEvent.click(dialog().getByRole("button", { name: /^Delete/ }));
    expect(sent()).toEqual([expect.objectContaining({ id: "provider:anthropic" })]);
  });

  it("damaged entries say so and can be deleted (AC-025d)", async () => {
    worker.data = {
      ...ALL,
      secrets: [{ id: "provider:openai", status: "damaged", keyMode: "stored", last4: "" }],
      ...{ voice: "damaged", consent: null, usage: [], damaged: ["consent", "usage"] },
    };
    render(<DataSettings />);
    expect(
      await screen.findByText(
        "This key is damaged and cannot be read. Delete it and add it again.",
      ),
    ).toBeDefined();
    for (const name of ["Voice profile", "Consent", "Usage counts"]) {
      expect(row(name).getByText(/is damaged and cannot be read/)).toBeDefined();
      expect(row(name).getByRole("button")).toBeDefined();
    }
  });

  it("a deleted flag is not recorded, and an open one tells what the install time is for", async () => {
    worker.data = { ...ALL, activatedWithin24h: "unset" };
    render(<DataSettings />);
    await screen.findByText(/cannot be worked out/);
    worker.data = { ...worker.data, isFlagDeleted: true };
    await tellChange();
    expect(await row("First drafts").findByText("Not recorded")).toBeDefined();
    expect(screen.queryByText(/cannot be worked out/)).toBeNull();
  });

  it("if nothing can be read, it says so and tries again", async () => {
    worker.failing = ["data.list"];
    render(<DataSettings />);
    expect((await screen.findByRole("alert")).textContent).toContain("Luddy could not read");
    worker.failing = [];
    await press("Try again");
    expect(await screen.findByText(/4F2A/)).toBeDefined();
  });
});

describe("deleting one item", () => {
  it.each([
    ["Delete OpenAI key", { type: "secret.delete", id: "provider:openai" }, "Anthropic key"],
    [
      "Delete search key",
      { type: "secret.delete", id: "search:tavily" },
      "Provider and app settings",
    ],
    [
      "Delete provider and app settings",
      { type: "data.delete", item: "settings" },
      "Voice profile",
    ],
    ["Delete voice profile", { type: "voice.delete" }, "Consent"],
    ["Delete consent", { type: "data.delete", item: "consent" }, "Usage counts"],
    ["Delete usage counts", { type: "data.delete", item: "usage" }, "First drafts"],
    ["Delete first drafts entry", { type: "data.delete", item: "activation" }, "Install time"],
    ["Delete install time", { type: "data.delete", item: "install-time" }, "What you agreed to"],
  ])("%s: only that, then the focus is on the next heading", async (label, message, next) => {
    await show();
    await press(label);
    expect(document.activeElement?.textContent).toBe("Cancel");
    expect(sent()).toEqual([]);
    await userEvent.click(dialog().getByRole("button", { name: label }));

    await waitFor(() => expect(document.activeElement).toBe(heading(next)));
    expect(sent()).toEqual([{ v: 1, ...message }]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    const item = label.replace("Delete ", "");
    expect(screen.getByText(`Deleted: ${item}.`).getAttribute("role")).toBe("status");
  });

  it("asks with the item's name, and Cancel deletes nothing", async () => {
    await show();
    await press("Delete voice profile");
    expect(screen.getByRole("alertdialog", { name: "Delete your voice profile?" })).toBeDefined();
    await press("Cancel");
    expect(sent()).toEqual([]);
    await waitFor(() =>
      expect(document.activeElement?.getAttribute("aria-label")).toBe("Delete voice profile"),
    );
  });

  it("says which keys go with the settings and which stay (review L4)", async () => {
    await show();
    await press("Delete provider and app settings");
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "Saved keys stay until you delete them. Keys that you only tried are deleted too.",
    );
  });

  it("shows on the row that it is at work", async () => {
    await show();
    let go = () => {};
    worker.wait = new Promise<void>((resolve) => (go = resolve));
    await press("Delete voice profile");
    await userEvent.click(dialog().getByRole("button", { name: "Delete voice profile" }));
    expect(screen.getByText("Deleting")).toBeDefined();
    go();
    await waitFor(() => expect(screen.queryByText("Deleting")).toBeNull());
    expect(row("Voice profile").getByText("Nothing stored")).toBeDefined();
  });

  it("a failure says what to do, and the item is still there (AC-025c)", async () => {
    worker.failing = ["voice.delete"];
    await show();
    await press("Delete voice profile");
    await userEvent.click(dialog().getByRole("button", { name: "Delete voice profile" }));
    expect((await dialog().findByRole("alert")).textContent).toBe(
      "The voice profile could not be deleted. Try again. If it fails again, removing Luddy from Chrome deletes its data.",
    );
    worker.failing = [];
    await userEvent.click(dialog().getByRole("button", { name: "Delete voice profile" }));
    await waitFor(() => expect(row("Voice profile").getByText("Nothing stored")).toBeDefined());
  });
});

describe("what you agreed to (AC-016d)", () => {
  it("shows the five points again, below their own heading", async () => {
    await show();
    expect(heading("What you agreed to").tagName).toBe("H2");
    for (const name of ["What Luddy reads", "You must be 18 or older"]) {
      expect(heading(name).tagName).toBe("H3");
    }
  });

  it("withdraws after a question, says so, and the settings stay", async () => {
    await show();
    await press("Withdraw consent");
    expect(
      dialog().getByText(
        "Luddy will stop reading at once. Your settings stay until you delete them.",
      ),
    ).toBeDefined();
    await userEvent.click(dialog().getByRole("button", { name: "Withdraw consent" }));
    expect(await screen.findByText("Consent withdrawn. Luddy is off.")).toBeDefined();
    expect(sent()).toEqual([{ v: 1, type: "consent.withdraw" }]);
    await waitFor(() => expect(document.activeElement).toBe(heading("What you agreed to")));
    expect(row("Provider and app settings").getByText("Side panel only")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Withdraw consent" })).toBeNull();
    expect(screen.getByRole("link", { name: "Review and decide" }).getAttribute("href")).toBe(
      "#/consent",
    );
  });

  it("a failure is said in the question", async () => {
    worker.failing = ["consent.withdraw"];
    await show();
    await press("Withdraw consent");
    await userEvent.click(dialog().getByRole("button", { name: "Withdraw consent" }));
    expect((await dialog().findByRole("alert")).textContent).toContain("could not be withdrawn");
  });
});
