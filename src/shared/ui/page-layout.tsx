import { type MouseEvent, type ReactNode, useRef } from "react";
import { common } from "@/shared/i18n/en/common";
import { LuddyMark } from "./luddy-mark";
import { TextLink } from "./text-link";

type PageLayoutProps = Readonly<{
  /** The settings navigation. Without it the content stands beside a free margin. */
  nav?: ReactNode;
  disclosureHref: string;
  privacyHref: string;
  children: ReactNode;
}>;

/** The title of a settings page. */
export const PageTitle = ({ children }: { children: string }) => (
  <h1 tabIndex={-1} className="mb-8 text-xl font-semibold text-balance outline-none">
    {children}
  </h1>
);

const Footer = ({
  disclosureHref,
  privacyHref,
}: Pick<PageLayoutProps, "disclosureHref" | "privacyHref">) => (
  <footer className="mt-auto border-t border-border px-4 py-4 md:px-8">
    <div className="mx-auto flex w-full max-w-280 flex-wrap gap-x-6 gap-y-2 text-sm">
      <TextLink href={disclosureHref}>{common.app.disclosure}</TextLink>
      <TextLink href={privacyHref} isExternal>
        {common.app.privacyPolicy}
      </TextLink>
    </div>
  </footer>
);

/** Header, content and footer of every extension page, on the grid of design-system §4. */
export function PageLayout({ nav, children, ...links }: PageLayoutProps) {
  const main = useRef<HTMLElement>(null);
  /** The part after `#` is the page, so the link cannot use it. */
  const skip = (event: MouseEvent) => {
    event.preventDefault();
    main.current?.focus();
  };
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        onClick={skip}
        className="sr-only rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground outline-ring focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus-visible:outline-focus focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        {common.app.skipToContent}
      </a>
      <header className="border-b border-border px-4 py-3 md:px-8">
        <div className="mx-auto flex w-full max-w-280 items-center gap-2 text-base font-semibold">
          <LuddyMark />
          {common.productName}
        </div>
      </header>
      <div className="px-4 py-8 md:px-8 lg:py-12">
        <div className="mx-auto w-full max-w-280 lg:grid lg:grid-cols-12 lg:gap-x-6">
          {nav && <div className="mb-8 max-w-reading lg:col-span-3 lg:mb-0">{nav}</div>}
          <main
            ref={main}
            id="main"
            tabIndex={-1}
            className={
              nav
                ? "max-w-reading outline-none lg:col-span-7"
                : "relative max-w-reading outline-none lg:col-span-7 lg:col-start-3"
            }
          >
            {children}
          </main>
        </div>
      </div>
      <Footer {...links} />
    </div>
  );
}
