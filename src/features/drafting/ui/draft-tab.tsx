import { drafting } from "@/shared/i18n/en/drafting";
import type { Workspace } from "@/shared/messaging/contracts";

/** SP1. Its own task fills it. */
export const DraftTab = ({ workspace }: { workspace: Workspace | null }) => (
  <>
    <h2 className="text-lg font-semibold">{drafting.title}</h2>
    {workspace && <p className="mt-3 text-sm wrap-anywhere">{workspace.source.text}</p>}
  </>
);
