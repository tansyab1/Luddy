import { onboarding } from "@/shared/i18n/en/onboarding";

/** The five points, always open. Their numbers stand in the margin, like notes to a text. */
export const Disclosure = ({ heading: Heading = "h2" }: { heading?: "h2" | "h3" }) => (
  <ol className="flex flex-col">
    {onboarding.disclosure.points.map(({ title, text }, index) => (
      <li key={title} className="flex border-t border-border py-5 md:py-6">
        <span
          aria-hidden="true"
          className="w-margin-column-width-compact shrink-0 text-lg font-semibold text-primary tabular-nums md:w-margin-column-width"
        >
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <Heading className="mb-1 text-lg font-semibold text-balance">{title}</Heading>
          <p className="text-base">{text}</p>
        </div>
      </li>
    ))}
  </ol>
);
