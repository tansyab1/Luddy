import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Checkbox } from "./checkbox";
import { Field } from "./field";
import { Input } from "./input";
import { Label } from "./label";
import { RadioGroup } from "./radio-group";
import { Select } from "./select";
import { Textarea } from "./textarea";

const classesOf = (element: Element) => [...element.classList];

/** The texts that a screen reader adds to the control, in their order. */
const describedBy = (control: HTMLElement) =>
  (control.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent);

const FOCUS = ["outline-ring", "focus-visible:outline-focus", "focus-visible:outline-solid"];

const MODES = [
  { value: "in-page", title: "In the page", description: "Luddy appears beside posts." },
  { value: "side-panel", title: "Side panel only", description: "You paste the text." },
];

describe("Label", () => {
  it("names its control", () => {
    render(
      <>
        <Label htmlFor="model">Model</Label>
        <Input id="model" />
      </>,
    );

    expect(screen.getByLabelText("Model").id).toBe("model");
  });
});

describe("Field", () => {
  it("names the control and shows the label, the help and the control in this order", () => {
    render(
      <Field label="API key" description="Find it in your account.">
        <Input />
      </Field>,
    );
    const control = screen.getByRole("textbox", { name: "API key" });
    const [label, help] = [screen.getByText("API key"), screen.getByText(/Find it/)];

    expect(describedBy(control)).toEqual(["Find it in your account."]);
    expect(label.compareDocumentPosition(help)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(help.compareDocumentPosition(control)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("links help and error, and marks the control and itself as invalid", () => {
    const { container } = render(
      <Field label="API key" description="Find it in your account." error="Enter a key.">
        <Input />
      </Field>,
    );
    const control = screen.getByRole("textbox");

    expect(describedBy(control)).toEqual(["Find it in your account.", "Enter a key."]);
    expect(control.getAttribute("aria-invalid")).toBe("true");
    expect(container.querySelector("[data-invalid=true]")).not.toBeNull();
    // An icon as well, so that the error is not known by its colour alone.
    expect(screen.getByText("Enter a key.").parentElement?.querySelector("svg")).not.toBeNull();
  });

  it("keeps a description that the control already has", () => {
    render(
      <>
        <p id="note">Only on this device.</p>
        <Field label="API key" description="Find it in your account.">
          <Input aria-describedby="note" />
        </Field>
      </>,
    );

    expect(describedBy(screen.getByRole("textbox"))).toEqual([
      "Only on this device.",
      "Find it in your account.",
    ]);
  });

  it("announces only an error that came from submitting", () => {
    const { rerender } = render(
      <Field label="API key" error="Enter a key.">
        <Input />
      </Field>,
    );
    expect(screen.queryByRole("alert")).toBeNull();

    rerender(
      <Field label="API key" error="Enter a key." isSubmitError>
        <Input />
      </Field>,
    );

    expect(screen.getByRole("alert").textContent).toBe("Enter a key.");
  });

  it("writes (optional) out as part of the name", () => {
    render(
      <Field label="Expertise" isOptional>
        <Textarea />
      </Field>,
    );

    expect(screen.getByRole("textbox", { name: "Expertise (optional)" })).toBeTruthy();
  });

  it("names a group of choices", () => {
    render(
      <Field label="Where should Luddy appear?" error="Choose one." isGroup>
        <RadioGroup options={MODES} value="" onValueChange={vi.fn()} />
      </Field>,
    );
    const group = screen.getByRole("radiogroup", { name: "Where should Luddy appear?" });

    expect(describedBy(group)).toEqual(["Choose one."]);
    expect(group.getAttribute("aria-invalid")).toBe("true");
  });

  it.each(["vertical", "horizontal"] as const)("%s keeps one name and one control", (direction) => {
    render(
      <Field label="Tone" orientation={direction}>
        <Input />
      </Field>,
    );

    expect(screen.getAllByRole("textbox", { name: "Tone" })).toHaveLength(1);
  });

  it("disables its control", () => {
    render(
      <Field label="Tone" isDisabled>
        <Input />
      </Field>,
    );

    expect(screen.getByRole("textbox").getAttribute("aria-disabled")).toBe("true");
  });
});

describe("Input", () => {
  it("takes text", async () => {
    render(<Input aria-label="Model" />);

    await userEvent.type(screen.getByRole("textbox"), "a-model");

    expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("a-model");
  });

  it("can be reached while disabled, but not changed", async () => {
    render(<Input aria-label="Model" defaultValue="a-model" disabled />);
    const input = screen.getByRole<HTMLInputElement>("textbox");

    await userEvent.tab();
    await userEvent.keyboard("x");

    expect(document.activeElement).toBe(input);
    expect(input.getAttribute("aria-disabled")).toBe("true");
    expect(input.value).toBe("a-model");
  });

  describe("secret", () => {
    const renderSecret = () => {
      render(
        <Field label="API key">
          <Input variant="secret" />
        </Field>,
      );
      return screen.getByLabelText<HTMLInputElement>("API key", { selector: "input" });
    };

    it("hides its value until the person asks for it, and hides it again", async () => {
      const input = renderSecret();
      expect(input.type).toBe("password");

      await userEvent.click(screen.getByRole("button", { name: "Show API key" }));
      expect(input.type).toBe("text");

      await userEvent.click(screen.getByRole("button", { name: "Hide API key" }));
      expect(input.type).toBe("password");
    });

    it("allows paste", async () => {
      const input = renderSecret();

      await userEvent.click(input);
      await userEvent.paste("made-up-value");

      expect(input.value).toBe("made-up-value");
    });

    it("is never sent to a spelling service", () => {
      expect(renderSecret().getAttribute("spellcheck")).toBe("false");
    });

    it("does not submit the form when its value is shown", async () => {
      const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
      render(
        <form onSubmit={onSubmit}>
          <Input variant="secret" aria-label="API key" />
        </form>,
      );

      await userEvent.click(screen.getByRole("button", { name: "Show" }));

      expect(onSubmit).not.toHaveBeenCalled();
    });
  });
});

describe("what Chrome keeps to restore a tab", () => {
  it.each(["default", "secret"] as const)("nothing of a %s input", async (variant) => {
    render(<Input variant={variant} aria-label="Field" />);
    const input = screen.getByLabelText<HTMLInputElement>("Field", { selector: "input" });

    expect(input.getAttribute("autocomplete")).toBe("off");
    if (variant === "secret") await userEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(input.getAttribute("autocomplete")).toBe("off");
  });
});

describe("Textarea", () => {
  it.each(["default", "draft"] as const)(
    "%s is in a form that tells Chrome not to keep its text for the next start",
    (variant) => {
      render(<Textarea aria-label="Draft" variant={variant} value="one" onChange={vi.fn()} />);

      const { form } = screen.getByRole<HTMLTextAreaElement>("textbox");
      expect(form?.getAttribute("autocomplete")).toBe("off");
    },
  );

  it.each(["default", "draft"] as const)("%s takes its direction from the text", (variant) => {
    render(<Textarea aria-label="Draft" variant={variant} value="مرحبا" onChange={vi.fn()} />);

    expect(screen.getByRole("textbox").getAttribute("dir")).toBe("auto");
  });

  it("draft grows with its text between two heights and then scrolls", () => {
    render(<Textarea aria-label="Draft" variant="draft" value={"one\ntwo\n"} onChange={vi.fn()} />);
    const textarea = screen.getByRole<HTMLTextAreaElement>("textbox");
    // The hidden copy of the text gives the row its height.
    const copy = textarea.form?.previousElementSibling as HTMLElement;

    expect(copy.textContent).toBe("one\ntwo\n ");
    expect(copy.getAttribute("aria-hidden")).toBe("true");
    for (const element of [copy, textarea]) {
      expect(classesOf(element)).toEqual(
        expect.arrayContaining(["min-h-draft-min-height", "max-h-draft-max-height"]),
      );
    }
    expect(classesOf(textarea)).toEqual(expect.arrayContaining(["resize-none", "overflow-y-auto"]));
  });

  it("cannot be changed while Luddy works on it, but keeps focus", async () => {
    const onChange = vi.fn();
    render(<Textarea aria-label="Draft" value="one" onChange={onChange} isBusy />);
    const textarea = screen.getByRole("textbox");

    await userEvent.type(textarea, "x");

    expect(textarea.getAttribute("aria-busy")).toBe("true");
    expect(document.activeElement).toBe(textarea);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("can be reached while disabled", async () => {
    render(<Textarea aria-label="Draft" disabled />);

    await userEvent.tab();

    expect(document.activeElement).toBe(screen.getByRole("textbox"));
    expect(screen.getByRole("textbox").getAttribute("aria-disabled")).toBe("true");
  });
});

describe("RadioGroup", () => {
  const Modes = ({ options = MODES, onChange = vi.fn() }) => {
    const [value, setValue] = useState("");
    return (
      <RadioGroup
        variant="choice"
        aria-label="Mode"
        options={options}
        value={value}
        onValueChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    );
  };
  const checked = () => screen.queryAllByRole("radio", { checked: true });

  it("may have no value, and Tab then reaches the first item without choosing it", async () => {
    render(<Modes />);

    await userEvent.tab();

    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "In the page" }));
    expect(checked()).toEqual([]);
  });

  it("chooses with Space, and moves and chooses with the arrow keys", async () => {
    render(<Modes />);

    await userEvent.tab();
    await userEvent.keyboard(" ");
    expect(checked()).toEqual([screen.getByRole("radio", { name: "In the page" })]);

    // Held, as a real key is: Radix chooses in the moment after the key goes down.
    await userEvent.keyboard("{ArrowDown>}");
    await waitFor(() =>
      expect(checked()).toEqual([screen.getByRole("radio", { name: "Side panel only" })]),
    );
  });

  it("choice: the whole label is the target, and the description is linked", async () => {
    render(<Modes />);

    await userEvent.click(screen.getByText("You paste the text."));

    const radio = screen.getByRole("radio", { name: "Side panel only" });
    expect(checked()).toEqual([radio]);
    expect(describedBy(radio)).toEqual(["You paste the text."]);
  });

  it("an option that is not available can be reached, says why, and cannot be chosen", async () => {
    const onChange = vi.fn();
    const [first, second] = MODES;
    render(
      <Modes
        onChange={onChange}
        options={[
          { ...first!, isDisabled: true, description: "Not in this version." } as (typeof MODES)[0],
          second!,
        ]}
      />,
    );
    const radio = screen.getByRole("radio", { name: "In the page" });

    await userEvent.tab();
    await userEvent.keyboard(" ");
    await userEvent.click(radio);

    expect(document.activeElement).toBe(radio);
    expect(radio.getAttribute("aria-disabled")).toBe("true");
    expect(describedBy(radio)).toEqual(["Not in this version."]);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("Checkbox", () => {
  it("is switched with Space and with its whole label", async () => {
    const onCheckedChange = vi.fn();
    render(<Checkbox onCheckedChange={onCheckedChange}>Claim 2 is supported</Checkbox>);
    const checkbox = screen.getByRole("checkbox", { name: "Claim 2 is supported" });

    await userEvent.tab();
    await userEvent.keyboard(" ");
    expect(checkbox.getAttribute("aria-checked")).toBe("true");

    await userEvent.click(screen.getByText("Claim 2 is supported"));
    expect(checkbox.getAttribute("aria-checked")).toBe("false");
    expect(onCheckedChange.mock.calls).toEqual([[true], [false]]);
  });

  it("can be reached while disabled, but not switched", async () => {
    render(<Checkbox disabled>Claim 2 is supported</Checkbox>);
    const checkbox = screen.getByRole("checkbox");

    await userEvent.tab();
    await userEvent.keyboard(" ");

    expect(document.activeElement).toBe(checkbox);
    expect(checkbox.getAttribute("aria-disabled")).toBe("true");
    expect(checkbox.getAttribute("aria-checked")).toBe("false");
  });
});

describe("Select", () => {
  // jsdom has no layout, so it lacks this browser function.
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  const TONES = [
    { value: "warm", label: "Warm" },
    { value: "direct", label: "Direct" },
    { value: "formal", label: "Formal" },
  ];
  const Tone = ({ disabled = false, onChange = vi.fn() }) => {
    const [value, setValue] = useState("");
    return (
      <Field label="Tone" error="Choose a tone.">
        <Select
          options={TONES}
          value={value}
          placeholder="Same as the post"
          disabled={disabled}
          onValueChange={(next) => {
            setValue(next);
            onChange(next);
          }}
        />
      </Field>
    );
  };
  const trigger = () => screen.getByRole("combobox", { name: "Tone" });

  it("always shows its value and marks the chosen option", async () => {
    render(<Tone />);
    expect(trigger().textContent).toContain("Same as the post");

    await userEvent.tab();
    await userEvent.keyboard("{Enter}{ArrowDown}{Enter}");

    expect(trigger().textContent).toContain("Direct");
    await userEvent.keyboard("{Enter}");
    const chosen = within(screen.getByRole("listbox")).getByRole("option", { name: "Direct" });
    expect(chosen.querySelector("svg")).not.toBeNull();
  });

  it("closes with Esc and gives focus back", async () => {
    render(<Tone />);
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("listbox")).toBeTruthy();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("takes the page out of reach while its list is open, and only then", async () => {
    const { container } = render(<Tone />);
    await userEvent.tab();

    await userEvent.keyboard("{Enter}");
    // Radix only hides the page from screen readers and leaves its controls focusable.
    expect(container.hasAttribute("inert")).toBe(true);
    expect(screen.getByRole("listbox").closest("[inert]")).toBeNull();

    await userEvent.keyboard("{Escape}");
    expect(container.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(trigger());
  });

  it("is linked with the error of its field", () => {
    render(<Tone />);

    expect(describedBy(trigger())).toEqual(["Choose a tone."]);
    expect(trigger().getAttribute("aria-invalid")).toBe("true");
  });

  it("can be reached while disabled, but not opened or changed by typing", async () => {
    const onChange = vi.fn();
    render(<Tone disabled onChange={onChange} />);

    await userEvent.tab();
    await userEvent.keyboard("{Enter}{ArrowDown}d");

    expect(document.activeElement).toBe(trigger());
    expect(trigger().getAttribute("aria-disabled")).toBe("true");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("every control", () => {
  it.each([
    ["Input", <Input key="i" aria-label="x" />, "textbox"],
    ["Textarea", <Textarea key="t" aria-label="x" />, "textbox"],
    ["Checkbox", <Checkbox key="c">x</Checkbox>, "checkbox"],
    [
      "Select",
      <Select key="s" aria-label="x" options={[]} value="" onValueChange={vi.fn()} />,
      "combobox",
    ],
    [
      "RadioGroup",
      <RadioGroup
        key="r"
        aria-label="x"
        options={[{ value: "a", title: "A" }]}
        value=""
        onValueChange={vi.fn()}
      />,
      "radio",
    ],
  ])("%s has a solid focus outline and no half-opacity ring", (_, element, role) => {
    render(element);
    const classes = classesOf(screen.getByRole(role));

    expect(classes).toEqual(expect.arrayContaining(FOCUS));
    expect(classes.filter((name) => /\/\d+$|outline-none/.test(name))).toEqual([]);
  });
});
