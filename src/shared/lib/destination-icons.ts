import type { Destination } from "@/shared/messaging/contracts";

/** The sign beside a destination line. Only what surely stays here gets the one for this device. */
export const iconsOf = (icon: Destination["icon"]) =>
  [icon === "device" ? "device" : "cloud"] as const;
