import { research } from "@/shared/i18n/en/research";

/** SP2. Its own task fills it. */
export const ResearchTab = ({ text }: { text: string | null }) => (
  <>
    <h2 className="text-lg font-semibold">{research.title}</h2>
    {text && <p className="mt-3 text-sm wrap-anywhere">{text}</p>}
  </>
);
