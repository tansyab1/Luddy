import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentProps, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";
import { DestinationLine } from "./destination-line";
import { needsTextNote, SourceText } from "./source-text";

const NOTE =
  "Public posts and comments only. Do not select or paste private messages. Selected or pasted text is sent as it is, including any names.";
const PARTIAL =
  "Only part of the text will be used. It is longer than this model can take. The first part will be sent.";

describe("DestinationLine", () => {
  const lineWith = (change: Partial<ComponentProps<typeof DestinationLine>> = {}) => (
    <DestinationLine
      id="where"
      line={{ text: "Sends to OpenAI, model-a.", icons: ["cloud"] }}
      onChange={vi.fn()}
      {...change}
    />
  );
  const sentence = () => document.getElementById("where")!;

  it("shows the sentence as it is, at 14 px, and never cuts it", () => {
    const text = `Sends to ${"very-long-host.".repeat(12)}invalid, model-a.`;
    render(lineWith({ line: { text, icons: ["cloud"] } }));

    expect(sentence().textContent).toBe(text);
    expect(sentence().closest(".text-sm")).not.toBeNull();
    expect(document.body.innerHTML).not.toMatch(/truncate|line-clamp|overflow-hidden/);
  });

  it.each([
    [["cloud"], ["lucide-cloud"]],
    [["device"], ["lucide-laptop"]],
    [
      ["device", "cloud"],
      ["lucide-laptop", "lucide-cloud"],
    ],
    [["unset"], ["lucide-circle-dashed"]],
  ] as const)("the icons %j are only decoration", (icons, names) => {
    const { container } = render(lineWith({ line: { text: "Made up.", icons } }));
    const shown = [...container.querySelectorAll("svg")];

    expect(shown).toHaveLength(names.length);
    names.forEach((name, index) => expect(shown[index]?.classList).toContain(name));
    expect(shown.every((icon) => icon.getAttribute("aria-hidden") === "true")).toBe(true);
  });

  it("tells politely when the destination changes, as one sentence", () => {
    const { rerender } = render(lineWith());
    const before = sentence();
    rerender(lineWith({ line: { text: "Sends to Anthropic, model-b.", icons: ["cloud"] } }));

    // The same element: a new one would not be announced.
    expect(sentence()).toBe(before);
    expect(before.getAttribute("aria-live")).toBe("polite");
    expect(before.getAttribute("aria-atomic")).toBe("true");
    expect(before.textContent).toBe("Sends to Anthropic, model-b.");
  });

  it("offers Change, which is described by the sentence", async () => {
    const onChange = vi.fn();
    render(lineWith({ onChange }));
    const button = screen.getByRole("button", {
      name: "Change",
      description: "Sends to OpenAI, model-a.",
    });
    await userEvent.click(button);

    expect(onChange).toHaveBeenCalledOnce();
  });
});

type SourceProps = ComponentProps<typeof SourceText>;
const post = { name: "post", label: "Post text", value: "A made-up post." };

describe("SourceText", () => {
  const sourceWith = (change: Partial<SourceProps> = {}) => (
    <SourceText
      origin="pasted"
      fields={[post]}
      onFieldChange={vi.fn()}
      onEdit={vi.fn()}
      noteId="note"
      {...change}
    />
  );

  it.each([
    ["selected text", { origin: "selection" }],
    ["pasted text", { origin: "pasted" }],
    ["selected text that is folded", { origin: "selection", isFolded: true }],
    ["an empty field", { origin: "pasted", fields: [{ ...post, value: "" }] }],
    ["text of the page that the user changed", { origin: "page", isChanged: true }],
  ] satisfies [string, Partial<SourceProps>][])("%s has the note", (_name, change) => {
    render(sourceWith(change));

    expect(document.getElementById("note")?.textContent).toBe(NOTE);
    // It cannot be dismissed.
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
  });

  it("text of the page that nobody touched has none", () => {
    render(sourceWith({ origin: "page", isFolded: true }));

    expect(screen.queryByText(NOTE)).toBeNull();
    expect(needsTextNote({ origin: "page", isChanged: false })).toBe(false);
    expect(needsTextNote({ origin: "page", isChanged: true })).toBe(true);
  });

  it("order: text, then note, then the notice about its length", () => {
    render(sourceWith({ isTooLong: true }));
    const parts = [screen.getByRole("textbox"), screen.getByText(NOTE), screen.getByText(PARTIAL)];

    for (const [index, part] of parts.slice(1).entries()) {
      expect(parts[index]!.compareDocumentPosition(part)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    }
  });

  it("the button that sends can refer to the line and to the note", () => {
    render(
      <>
        {sourceWith()}
        <DestinationLine id="where" line={{ text: "Made up.", icons: ["cloud"] }} />
        <Button aria-describedby="note where">Draft comments</Button>
      </>,
    );

    expect(
      screen.getByRole("button", { name: "Draft comments", description: `${NOTE} Made up.` }),
    ).toBeDefined();
  });

  it("shows one labelled field for each text, with its error", async () => {
    const onFieldChange = vi.fn();
    const fields: SourceProps["fields"] = [
      { ...post, value: "", error: "Add the post text first." },
      { name: "comments", label: "Other visible comments", value: "", isOptional: true },
    ];
    render(sourceWith({ fields, onFieldChange }));
    await userEvent.type(screen.getByRole("textbox", { name: /Other visible comments/ }), "x");

    expect(screen.getByRole("textbox", { name: "Post text" }).getAttribute("aria-invalid")).toBe(
      "true",
    );
    expect(screen.getByText("Add the post text first.")).toBeDefined();
    expect(onFieldChange).toHaveBeenCalledExactlyOnceWith("comments", "x");
  });

  it("says that only the visible text is used", () => {
    render(sourceWith({ origin: "page", isFolded: true, isShortened: true }));

    expect(screen.getByRole("status").textContent).toBe("Using visible text only.");
  });

  it.each([
    ["Change", {}],
    ["Edit text", { isTooLong: true }],
  ])("%s opens folded text and moves focus into it", async (name, change) => {
    const onEdit = vi.fn();
    const Folding = () => {
      const [isFolded, setFolded] = useState(true);
      const open = () => {
        onEdit();
        setFolded(false);
      };
      return sourceWith({ ...change, isFolded, onEdit: open });
    };
    render(<Folding />);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("A made-up post.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name }));

    expect(onEdit).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Post text" }));
  });

  it("Edit text moves focus also when the field is already open", async () => {
    render(sourceWith({ isTooLong: true }));
    await userEvent.click(screen.getByRole("button", { name: "Edit text" }));

    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Post text" }));
  });
});
