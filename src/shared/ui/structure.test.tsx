import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Accordion } from "./accordion";
import { AlertDialog } from "./alert-dialog";
import { Button } from "./button";
import { Tabs } from "./tabs";

const classesOf = (element: Element) => [...element.classList];

describe("Tabs", () => {
  const Panel = ({ onChange = vi.fn() }) => {
    const [tab, setTab] = useState("draft");
    return (
      <Tabs
        aria-label="Luddy"
        value={tab}
        onValueChange={(next) => {
          setTab(next);
          onChange(next);
        }}
        items={[
          { value: "draft", label: "Draft", content: "Paste a post." },
          { value: "research", label: "Research", content: "Check the claims." },
        ]}
      />
    );
  };
  const tab = (name: string) => screen.getByRole("tab", { name });

  it("arrow keys, Home and End move focus without activating", async () => {
    const onChange = vi.fn();
    render(<Panel onChange={onChange} />);

    await userEvent.tab();
    expect(document.activeElement).toBe(tab("Draft"));

    for (const [key, name] of [
      ["{ArrowRight}", "Research"],
      ["{ArrowRight}", "Draft"],
      ["{End}", "Research"],
      ["{Home}", "Draft"],
      ["{ArrowLeft}", "Research"],
    ] as const) {
      await userEvent.keyboard(key);
      await waitFor(() => expect(document.activeElement).toBe(tab(name)));
    }

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("tabpanel").textContent).toBe("Paste a post.");
  });

  it.each(["{Enter}", " "])("%j shows the tab that has focus", async (key) => {
    render(<Panel />);
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(document.activeElement).toBe(tab("Research")));

    await userEvent.keyboard(key);

    expect(tab("Research").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel", { name: "Research" }).textContent).toBe(
      "Check the claims.",
    );
  });

  it("marks the selected tab with a rule and with weight", () => {
    render(<Panel />);

    expect(screen.getByRole("tablist", { name: "Luddy" })).toBeTruthy();
    expect(classesOf(tab("Draft"))).toEqual(
      expect.arrayContaining(["aria-selected:border-primary", "aria-selected:font-semibold"]),
    );
  });
});

describe("Accordion", () => {
  const DRAFTS = [
    { value: "insight", label: "Add insight", preview: "Small teams", content: "Draft one" },
    { value: "question", label: "Ask a question", preview: "How did you", content: "Draft two" },
  ];
  const Ledger = ({ headingLevel = 3 as const }) => {
    const [open, setOpen] = useState("insight");
    return (
      <Accordion headingLevel={headingLevel} items={DRAFTS} value={open} onValueChange={setOpen} />
    );
  };
  const row = (name: string) => screen.getByRole("button", { name });
  const isOpen = (name: string) => row(name).getAttribute("aria-expanded") === "true";

  it("opening one row closes the other, and focus stays on the header", async () => {
    render(<Ledger />);
    expect([isOpen("Add insight"), isOpen("Ask a question")]).toEqual([true, false]);

    await userEvent.click(row("Ask a question"));

    expect([isOpen("Add insight"), isOpen("Ask a question")]).toEqual([false, true]);
    expect(screen.queryByText("Draft one")).toBeNull();
    expect(screen.getByRole("region", { name: "Ask a question" }).textContent).toBe("Draft two");
    expect(document.activeElement).toBe(row("Ask a question"));
  });

  it.each(["{Enter}", " "])("%j opens and closes a row", async (key) => {
    render(<Ledger />);
    await userEvent.tab();

    await userEvent.keyboard(key);
    expect(isOpen("Add insight")).toBe(false);

    await userEvent.keyboard(key);
    expect(isOpen("Add insight")).toBe(true);
  });

  it("a closed row shows two lines of its text; an open one shows the text itself", () => {
    render(<Ledger />);
    const preview = screen.getByText("How did you");

    expect(classesOf(preview)).toContain("line-clamp-2");
    expect(preview.getAttribute("dir")).toBe("auto");
    expect(screen.queryByText("Small teams")).toBeNull();
  });

  it("the target covers the whole closed row", () => {
    render(<Ledger />);

    // The button's area covers the whole closed row. A real browser checks the click itself.
    // In an open row the area must not exist: it would push the arrow away from the edge.
    expect(classesOf(row("Ask a question")).filter((name) => name.includes("after:"))).toEqual([
      "not-aria-expanded:after:absolute",
      "not-aria-expanded:after:inset-0",
    ]);
  });

  it.each([2, 3, 4] as const)("has headings of level %i that hold the label only", (level) => {
    render(<Accordion headingLevel={level} items={DRAFTS} value="" onValueChange={vi.fn()} />);

    const headings = screen.getAllByRole("heading", { level });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "Add insight",
      "Ask a question",
    ]);
  });

  it("numbers the rows in the margin, for the eye only", () => {
    render(<Ledger />);

    for (const [index, mark] of screen.getAllByText(/^[12]$/).entries()) {
      expect(mark.textContent).toBe(String(index + 1));
      expect(mark.getAttribute("aria-hidden")).toBe("true");
      expect(classesOf(mark)).toEqual(
        expect.arrayContaining(["w-margin-column-width-compact", "@regular:w-margin-column-width"]),
      );
    }
  });
});

describe("AlertDialog", () => {
  const onConfirm = vi.fn();
  const Row = ({ isBusy = false, error }: { isBusy?: boolean; error?: string }) => {
    const [isOpen, setIsOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setIsOpen(true)}>Delete voice profile</Button>
        <AlertDialog
          open={isOpen}
          title="Delete your voice profile?"
          confirmLabel="Delete voice profile"
          isBusy={isBusy}
          error={error}
          onConfirm={onConfirm}
          onCancel={() => setIsOpen(false)}
        >
          Drafts will use no saved tone from now on.
        </AlertDialog>
      </>
    );
  };
  const opener = () => screen.getByRole("button", { name: "Delete voice profile" });
  const openDialog = async () => {
    await userEvent.click(opener());
    return screen.getByRole("alertdialog");
  };
  const inDialog = (dialog: HTMLElement, name: string) =>
    within(dialog).getByRole("button", { name });

  it("names the item to delete in its title and on its button", async () => {
    render(<Row />);

    const dialog = await openDialog();

    expect(dialog).toBe(screen.getByRole("alertdialog", { name: "Delete your voice profile?" }));
    expect(
      document.getElementById(dialog.getAttribute("aria-describedby") ?? "")?.textContent,
    ).toBe("Drafts will use no saved tone from now on.");
    expect(inDialog(dialog, "Delete voice profile")).toBeTruthy();
  });

  it("starts on Cancel and keeps focus inside", async () => {
    render(<Row />);
    const dialog = await openDialog();

    expect(document.activeElement).toBe(inDialog(dialog, "Cancel"));
    await userEvent.tab();
    expect(document.activeElement).toBe(inDialog(dialog, "Delete voice profile"));
    await userEvent.tab();
    expect(document.activeElement).toBe(inDialog(dialog, "Cancel"));
  });

  it.each(["{Escape}", "{Enter}"])(
    "%s on Cancel closes it, confirms nothing and gives focus back to the opener",
    async (key) => {
      render(<Row />);
      await openDialog();

      await userEvent.keyboard(key);

      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(onConfirm).not.toHaveBeenCalled();
      await waitFor(() => expect(document.activeElement).toBe(opener()));
    },
  );

  it("stays open after confirming, so that work and failure can be shown", async () => {
    render(<Row />);
    const dialog = await openDialog();

    await userEvent.click(inDialog(dialog, "Delete voice profile"));

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.getByRole("alertdialog")).toBe(dialog);
  });

  it("cannot be left or confirmed again while it works", async () => {
    render(<Row isBusy />);
    const dialog = await openDialog();

    await userEvent.keyboard("{Escape}");
    await userEvent.click(inDialog(dialog, "Cancel"));
    await userEvent.click(inDialog(dialog, "Delete voice profile"));

    expect(screen.getByRole("alertdialog")).toBe(dialog);
    expect(inDialog(dialog, "Delete voice profile").getAttribute("aria-busy")).toBe("true");
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("shows inside what went wrong", async () => {
    render(<Row error="Luddy could not delete it. Nothing was changed." />);
    const dialog = await openDialog();

    expect(within(dialog).getByRole("alert").textContent).toContain("Luddy could not delete it.");
  });
});
