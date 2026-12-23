import type { ReactNode } from "react";

export const LONG_WORD = "Donaudampfschifffahrtsgesellschaftskapitänsmütze";

/** One component with its states. A test finds it through the `data-gallery` name. */
export const Group = ({ name, children }: { name: string; children: ReactNode }) => (
  <section aria-label={name} data-gallery={name} className="flex flex-col gap-4">
    <h2 className="text-lg font-semibold">{name}</h2>
    {children}
  </section>
);
