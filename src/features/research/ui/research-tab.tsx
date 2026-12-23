import { research } from "@/shared/i18n/en/research";
import type { Workspace } from "@/shared/messaging/contracts";

/** SP2. Its own task fills it. */
export const ResearchTab = ({ workspace }: { workspace: Workspace | null }) => (
  <>
    <h2 className="text-lg font-semibold">{research.title}</h2>
    {workspace && <p className="mt-3 text-sm wrap-anywhere">{workspace.source.text}</p>}
  </>
);
