import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { mountCard } from "@/features/in-page/ui/card/mount-card";

/** The trigger script, which runs in the same world, takes it from here. */
export default defineUnlistedScript(() => {
  globalThis.luddyCard = mountCard;
});
