import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Alert } from "./alert";
import { Badge } from "./badge";
import { Button } from "./button";
import { Skeleton } from "./skeleton";

const button = () => screen.getByRole("button");
const classesOf = (element: Element) => [...element.classList];

describe("Button", () => {
  it("does not submit a form unless it is asked to", () => {
    render(<Button>Save voice</Button>);

    expect(button().getAttribute("type")).toBe("button");
  });

  it("calls onClick with the mouse and the keyboard", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Copy</Button>);

    await userEvent.click(button());
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");

    expect(onClick).toHaveBeenCalledTimes(3);
  });

  describe("while loading", () => {
    it("sets aria-busy and keeps its label as its name", () => {
      const { rerender } = render(<Button>Test connection</Button>);
      expect(button().hasAttribute("aria-busy")).toBe(false);

      rerender(<Button isLoading>Test connection</Button>);

      expect(button().getAttribute("aria-busy")).toBe("true");
      expect(screen.getByRole("button", { name: "Test connection" })).toBe(button());
    });

    it("keeps its width: the progress mark takes no room", () => {
      render(<Button isLoading>Test connection</Button>);
      const mark = button().querySelector("[aria-hidden=true]");

      expect(classesOf(mark as Element)).toContain("absolute");
      expect(classesOf(button())).toContain("relative");
    });

    it("keeps focus and starts nothing a second time", async () => {
      const onClick = vi.fn();
      render(
        <Button isLoading onClick={onClick}>
          Test connection
        </Button>,
      );

      await userEvent.click(button());

      expect(document.activeElement).toBe(button());
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe("while disabled", () => {
    it("sets aria-disabled and can still be reached, so that its reason can be found", async () => {
      render(<Button disabled>Insert</Button>);

      await userEvent.tab();

      expect(button().getAttribute("aria-disabled")).toBe("true");
      expect(button().hasAttribute("disabled")).toBe(false);
      expect(document.activeElement).toBe(button());
    });

    it("does nothing and does not submit", async () => {
      const onClick = vi.fn();
      const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
      render(
        <form onSubmit={onSubmit}>
          <Button type="submit" disabled onClick={onClick}>
            Save voice
          </Button>
        </form>,
      );

      await userEvent.click(button());
      await userEvent.keyboard("{Enter}");

      expect(onClick).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  it("wraps a long label and never cuts it", () => {
    render(<Button>Review what Luddy does with text</Button>);
    const classes = classesOf(button());

    expect(
      classes.filter((name) => /nowrap|truncate|ellipsis|line-clamp|^h-|overflow/.test(name)),
    ).toEqual([]);
    expect(classes).toContain("min-h-control-md");
    // `anywhere` also lets a single long word shrink; `break-word` does not inside a flex row.
    expect(classes).toContain("wrap-anywhere");
  });

  it.each([
    ["sm", "min-h-control-sm"],
    ["default", "min-h-control-md"],
    ["lg", "min-h-control-lg"],
    ["icon", "size-control-sm"],
  ] as const)("size %s", (size, expected) => {
    render(
      <Button size={size} aria-label="Close">
        x
      </Button>,
    );

    expect(classesOf(button())).toContain(expected);
  });

  it.each(["default", "outline", "ghost", "destructive", "link"] as const)(
    "variant %s has a solid focus outline and no half-opacity ring",
    (variant) => {
      render(<Button variant={variant}>Copy</Button>);
      const classes = classesOf(button());

      expect(classes).toEqual(
        expect.arrayContaining([
          "focus-visible:outline-focus",
          // Always in the ring's colour, so that it does not fade in from the text colour.
          "outline-ring",
          "focus-visible:outline-offset-2",
        ]),
      );
      expect(
        classes.filter((name) => /ring-(?!offset)|\/\d+$/.test(name) && !name.includes("outline")),
      ).toEqual([]);
    },
  );
});

describe("Alert", () => {
  it.each([
    ["info", "status"],
    ["warning", "status"],
    ["success", "status"],
    ["danger", "alert"],
  ] as const)("%s has the role %s", (variant, role) => {
    render(
      <Alert variant={variant} title="Using visible text only.">
        Open the post fully, then choose Read again.
      </Alert>,
    );

    const alert = screen.getByRole(role);
    expect(alert.textContent).toContain("Using visible text only.");
    expect(alert.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("shows its actions inside", async () => {
    const onClick = vi.fn();
    render(
      <Alert variant="danger" actions={<Button onClick={onClick}>Check key</Button>}>
        OpenAI did not accept your key.
      </Alert>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Check key" }));

    expect(screen.getByRole("alert").contains(button())).toBe(true);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("can be dismissed only if it says so", async () => {
    const onDismiss = vi.fn();
    const { rerender } = render(<Alert variant="info">Saved.</Alert>);
    expect(screen.queryByRole("button")).toBeNull();

    rerender(
      <Alert variant="info" onDismiss={onDismiss}>
        Saved.
      </Alert>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

describe("Badge", () => {
  it("is plain text", () => {
    render(<Badge variant="active">Active</Badge>);
    const badge = screen.getByText("Active");

    expect(badge.tagName).toBe("SPAN");
    expect(badge.hasAttribute("role")).toBe(false);
  });

  it("shows the active one in another way than by colour alone", () => {
    render(
      <>
        <Badge>Cloud</Badge>
        <Badge variant="active">Active</Badge>
      </>,
    );

    expect(classesOf(screen.getByText("Cloud"))).not.toContain("font-semibold");
    expect(classesOf(screen.getByText("Active"))).toContain("font-semibold");
  });
});

describe("Skeleton", () => {
  it("is hidden from assistive technology", () => {
    const { container } = render(<Skeleton lines={2} />);

    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
    expect(container.textContent).toBe("");
  });

  it("has as many lines as asked, each static with reduced motion", () => {
    const { container } = render(<Skeleton lines={3} />);
    const lines = [...(container.firstElementChild?.children ?? [])];

    expect(lines).toHaveLength(3);
    for (const line of lines) {
      expect(classesOf(line)).toEqual(
        expect.arrayContaining(["animate-skeleton", "motion-reduce:animate-none"]),
      );
    }
  });
});
