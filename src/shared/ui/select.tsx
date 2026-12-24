import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { Select as SelectPrimitive } from "radix-ui";
import type { Ref } from "react";
import { cn } from "@/shared/lib/cn";
import { useFieldControl } from "./field";
import { controlClasses } from "./input";

const ICON_STROKE = 1.75;
const LIST_OFFSET_PX = 4;
/** Radix measures these when the list opens. */
const LIST_SIZE = {
  minWidth: "var(--radix-select-trigger-width)",
  maxWidth: "var(--radix-select-content-available-width)",
  maxHeight: "var(--radix-select-content-available-height)",
};

type SelectOption = Readonly<{ value: string; label: string }>;

type SelectProps = Readonly<{
  ref?: Ref<HTMLButtonElement>;
  options: readonly SelectOption[];
  /** Empty while nothing is chosen: the placeholder is shown then. */
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
  onBlur?: () => void;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}>;

/** Radix hides the page from screen readers only. This also takes its controls out of reach. */
function shieldPage(list: HTMLElement | null) {
  const rest = [...document.body.children].filter(
    (element) => list && !element.contains(list) && !element.hasAttribute("inert"),
  );
  for (const element of rest) element.setAttribute("inert", "");
  return () => {
    for (const element of rest) element.removeAttribute("inert");
  };
}

const OptionList = ({ options }: Pick<SelectProps, "options">) => (
  <SelectPrimitive.Content
    ref={shieldPage}
    data-slot="select-content"
    position="popper"
    sideOffset={LIST_OFFSET_PX}
    collisionPadding={LIST_OFFSET_PX}
    style={LIST_SIZE}
    className="z-dropdown overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-overlay transition-opacity duration-normal ease-out-expo motion-reduce:transition-none starting:opacity-0"
  >
    <SelectPrimitive.ScrollUpButton className="grid place-items-center py-1">
      <ChevronUp aria-hidden="true" strokeWidth={ICON_STROKE} className="size-4" />
    </SelectPrimitive.ScrollUpButton>
    <SelectPrimitive.Viewport className="p-1">
      {options.map(({ value, label }) => (
        <SelectPrimitive.Item
          key={value}
          value={value}
          className="flex min-h-control-sm cursor-pointer items-center justify-between gap-3 rounded-sm px-2 py-1 text-base outline-ring select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-highlighted:outline-focus data-highlighted:-outline-offset-2 data-highlighted:outline-solid"
        >
          <SelectPrimitive.ItemText>{label}</SelectPrimitive.ItemText>
          <SelectPrimitive.ItemIndicator>
            <Check aria-hidden="true" strokeWidth={ICON_STROKE} className="size-4" />
          </SelectPrimitive.ItemIndicator>
        </SelectPrimitive.Item>
      ))}
    </SelectPrimitive.Viewport>
    <SelectPrimitive.ScrollDownButton className="grid place-items-center py-1">
      <ChevronDown aria-hidden="true" strokeWidth={ICON_STROKE} className="size-4" />
    </SelectPrimitive.ScrollDownButton>
  </SelectPrimitive.Content>
);

/**
 * One choice from five or more short options. Its list is a portal, so it is for the side panel and
 * extension pages only, never for LinkedIn's page.
 */
export function Select({ ref, ...props }: SelectProps) {
  const { options, value, onValueChange, placeholder, name, className, onBlur } = props;
  const links = useFieldControl(props);
  const isDisabled = links["aria-disabled"] === true;
  return (
    <SelectPrimitive.Root
      value={value}
      name={name}
      // Radix would take a disabled button out of the keyboard's reach, so it is kept shut instead.
      open={isDisabled ? false : undefined}
      onValueChange={isDisabled ? undefined : onValueChange}
    >
      <SelectPrimitive.Trigger
        ref={ref}
        data-slot="select-trigger"
        {...links}
        aria-label={props["aria-label"]}
        onBlur={onBlur}
        className={cn(
          controlClasses,
          "flex min-h-control-md items-center justify-between gap-2 py-1 text-left not-aria-disabled:cursor-pointer data-placeholder:text-muted-foreground",
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDown
            aria-hidden="true"
            strokeWidth={ICON_STROKE}
            className="size-4 shrink-0 text-muted-foreground"
          />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <OptionList options={options} />
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
