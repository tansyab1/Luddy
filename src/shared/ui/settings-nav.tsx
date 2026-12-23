import { common } from "@/shared/i18n/en/common";
import { cn } from "@/shared/lib/cn";

type SettingsNavProps = Readonly<{
  items: readonly Readonly<{ href: string; label: string; isCurrent: boolean }>[];
}>;

/** The settings as a list with hairlines. A stroke in the margin marks the page that is open. */
export const SettingsNav = ({ items }: SettingsNavProps) => (
  <nav aria-label={common.app.settings}>
    <ul className="border-t border-sidebar-border">
      {items.map(({ href, label, isCurrent }) => (
        <li key={href} className="border-b border-sidebar-border">
          <a
            href={href}
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "flex min-h-control-lg items-center border-l-2 px-3 text-sm outline-ring transition-colors duration-fast ease-standard focus-visible:outline-focus focus-visible:outline-offset-2 focus-visible:outline-solid",
              isCurrent
                ? "border-primary bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                : "border-transparent text-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            )}
          >
            {label}
          </a>
        </li>
      ))}
    </ul>
  </nav>
);
