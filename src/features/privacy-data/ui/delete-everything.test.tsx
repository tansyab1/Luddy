import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import {
  dialog,
  NOTHING,
  prepareDataPage,
  press,
  sent,
  worker,
} from "../../../../tests/setup/data-page";
import { forgetErased, wasErased } from "@/shared/lib/erased-notice";
import { DataSettings } from "./data-settings";

const show = async () => {
  render(<DataSettings />);
  await screen.findByText(/ends in 4F2A/);
};
const confirm = () => userEvent.click(dialog().getByRole("button", { name: "Delete everything" }));

beforeEach(() => {
  forgetErased();
  prepareDataPage();
});

describe("Delete everything", () => {
  it("stands last, lists what goes, and starts on Cancel", async () => {
    await show();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((one) => one.textContent);
    expect(headings.at(-1)).toBe("Delete everything");
    await press("Delete everything");
    expect(
      screen.getByRole("alertdialog", { name: "Delete everything Luddy stores?" }),
    ).toBeDefined();
    expect(document.activeElement?.textContent).toBe("Cancel");
    const items = within(dialog().getByRole("list")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      ...[
        "OpenAI key",
        "Anthropic key",
        "Search key",
        "Provider and app settings",
        "Voice profile",
      ],
      ...["Consent", "Usage counts", "First drafts", "Install time"],
      ...["Drafts and research in memory", "Site access that you gave Luddy"],
    ]);
    await press("Cancel");
    expect(sent()).toEqual([]);
  });

  it("opens the first step, which says what has happened", async () => {
    await show();
    await press("Delete everything");
    await confirm();
    await waitFor(() => expect(window.location.hash).toBe("#/consent"));
    expect(sent()).toEqual([{ v: 1, type: "data.delete-all" }]);
    expect(wasErased()).toBe(true);
  });

  it("a failure is said, and the next try works", async () => {
    worker.failing = ["data.delete-all"];
    await show();
    await press("Delete everything");
    await confirm();
    expect((await dialog().findByRole("alert")).textContent).toContain(
      "Not everything could be deleted. Try again.",
    );
    expect(window.location.hash).toBe("#/data");
    worker.failing = [];
    await confirm();
    await waitFor(() => expect(window.location.hash).toBe("#/consent"));
  });

  it("is there too if nothing can be listed, because access may be left", async () => {
    worker.data = NOTHING;
    render(<DataSettings />);
    await screen.findAllByText("Nothing stored");
    await press("Delete everything");
    expect(within(dialog().getByRole("list")).getAllByRole("listitem")).toHaveLength(2);
  });

  it("names everything that may be there if Luddy cannot read what it stores", async () => {
    worker.failing = ["data.list"];
    render(<DataSettings />);
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.queryByRole("link", { name: "Open Privacy and data" })).toBeNull();
    await press("Delete everything");
    const items = within(dialog().getByRole("list")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      ...["AI keys", "Search key", "Provider and app settings", "Voice profile", "Consent"],
      ...["Usage counts", "First drafts", "Install time"],
      ...["Drafts and research in memory", "Site access that you gave Luddy"],
    ]);
  });
});
