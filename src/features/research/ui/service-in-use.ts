import type { PublicState } from "@/shared/messaging/contracts";
import { SERVICE_DESCRIPTIONS, type ServiceDescription } from "../domain/search-service";

/** Null: the provider's own search, or none. */
export const serviceInUse = ({ source }: PublicState["search"]): ServiceDescription | null =>
  SERVICE_DESCRIPTIONS.find(({ id }) => id === source) ?? null;
