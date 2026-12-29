import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataSettings } from "@/features/privacy-data/ui/data-settings";
import {
  ALL,
  AT,
  heading,
  NOTHING,
  prepareDataPage,
  press,
  row,
  sent,
  tellChange,
  worker,
} from "../../../../tests/setup/data-page";

const section = () => {
  const found = heading("Usage summary").closest("section");
  if (!found) throw new Error("no section");
  return within(found);
};
const preview = () => section().getByText(/activated_within_24h/).textContent;

/** Each file that was given to the browser: its name, and what it holds. */
let files: readonly Readonly<{ name: string; blob: Blob }>[] = [];
const makeAddress = vi.fn<(blob: Blob) => string>();
const show = async () => {
  render(<DataSettings />);
  await screen.findByText(/ends in 4F2A/);
};

beforeEach(() => {
  prepareDataPage();
  files = [];
  let last: Blob | null = null;
  makeAddress.mockReset().mockImplementation((blob) => {
    last = blob;
    return "blob:made-up";
  });
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: makeAddress, revokeObjectURL: vi.fn() }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    if (last) files = [...files, { name: this.download, blob: last }];
  });
});

describe("the usage summary on ST5 (R-026)", () => {
  it("stands between what is stored and what was agreed to", async () => {
    await show();
    expect(screen.getAllByRole("heading", { level: 2 }).map((one) => one.textContent)).toEqual([
      ...["Stored on this device", "Usage summary", "What you agreed to", "Delete everything"],
    ]);
  });

  it("offers the file only after the preview, and saves exactly the preview (AC-026a)", async () => {
    await show();
    expect(screen.queryByRole("button", { name: "Save file" })).toBeNull();
    await press("Preview summary");
    expect(document.activeElement).toBe(heading("What the file will hold"));
    const shown = preview();
    await press("Save file");

    expect(files.map(({ name }) => name)).toEqual(["luddy-usage-summary.json"]);
    expect(await files[0]?.blob.text()).toBe(shown);
    expect(section().getByText("Chrome is saving the file.").getAttribute("role")).toBe("status");
    // Nothing leaves the page, not even to the worker.
    expect(sent()).toEqual([]);
  });

  it("holds no key end, address, model, install time or installation (AC-026b)", async () => {
    worker.data = {
      ...ALL,
      usage: [
        ...ALL.usage,
        {
          ...{ date: "2026-12-01", event: "installed", providerType: null },
          ...{ outcome: "completed", count: 1 },
        },
      ],
    };
    await show();
    await press("Preview summary");
    for (const secret of ["4F2A", "model-a", "https", AT, "installed", "2026-12-01"]) {
      expect(preview(), secret).not.toContain(secret);
    }
  });

  it("says so if there is no usage, and offers no file (AC-026c)", async () => {
    worker.data = { ...NOTHING, usage: [] };
    render(<DataSettings />);
    expect(await screen.findByText("No usage yet.")).toBeDefined();
    expect(section().queryByRole("button")).toBeNull();
  });

  it("does not call damaged counts no usage", async () => {
    worker.data = { ...ALL, usage: [], damaged: ["usage"] };
    await show();
    expect(section().getByText(/damaged and cannot be read/)).toBeDefined();
    expect(screen.queryByText("No usage yet.")).toBeNull();
    expect(section().queryByRole("button")).toBeNull();
  });

  it("a file that could not be made is an error, and trying again works", async () => {
    await show();
    await press("Preview summary");
    makeAddress.mockImplementationOnce(() => {
      throw new Error("no memory");
    });
    await press("Save file");
    expect(section().getByRole("alert").textContent).toBe("The file was not saved. Try again.");
    expect(files).toEqual([]);

    await press("Save file");
    expect(section().queryByRole("alert")).toBeNull();
    expect(files).toHaveLength(1);
  });

  it("deleted counts are gone from the preview too", async () => {
    await show();
    await press("Preview summary");
    worker.data = { ...worker.data, usage: [] };
    await tellChange();
    await waitFor(() => expect(section().getByText("No usage yet.")).toBeDefined());
    expect(row("Usage counts").getByText("Nothing stored")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Save file" })).toBeNull();
  });

  it("works with the keyboard alone", async () => {
    await show();
    (await screen.findByRole("button", { name: "Preview summary" })).focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.tab();
    expect(document.activeElement?.textContent).toContain("Copy");
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe("Save file");
    await userEvent.keyboard(" ");
    expect(files).toHaveLength(1);
  });
});
