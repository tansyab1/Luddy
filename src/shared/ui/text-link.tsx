import { ExternalLink } from "lucide-react";
import { common } from "@/shared/i18n/en/common";

type TextLinkProps = Readonly<{
  href: string;
  children: string;
  /** Opens a new tab, and says so. */
  isExternal?: boolean;
  /** For a title from the web, which can be long or run from right to left. */
  isForeign?: boolean;
}>;

/** A link in or below a text. */
export function TextLink(props: TextLinkProps) {
  const { href, children, isExternal = false, isForeign = false } = props;
  return (
    <a
      href={href}
      {...(isExternal && { target: "_blank", rel: "noopener noreferrer" })}
      className="inline-flex min-h-6 max-w-full items-center gap-1 rounded-sm wrap-anywhere text-primary underline underline-offset-4 outline-ring transition-colors duration-fast ease-standard hover:text-primary-hover focus-visible:outline-focus focus-visible:outline-offset-2 focus-visible:outline-solid"
    >
      {isExternal ? (
        <>
          <span className="min-w-0">
            {isForeign ? <bdi dir="auto">{children}</bdi> : children}{" "}
            <span className="sr-only">{`(${common.opensInNewTab})`}</span>
          </span>
          <ExternalLink aria-hidden="true" strokeWidth={1.75} className="size-4 shrink-0" />
        </>
      ) : (
        children
      )}
    </a>
  );
}
