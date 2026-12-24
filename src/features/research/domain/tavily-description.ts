import { tavilyDataNotice, tavilyLabel } from "@/shared/i18n/en/tavily";
import type { ServiceDescription } from "./search-service";

export const tavilyDescription: ServiceDescription = {
  id: "tavily",
  label: tavilyLabel,
  origin: "https://api.tavily.com",
  pricingUrl: "https://docs.tavily.com/documentation/api-credits",
  dataNotice: tavilyDataNotice,
};
