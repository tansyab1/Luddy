import type { ProviderType } from "@/shared/messaging/errors";
import { FIXED_ORIGINS } from "../domain/addresses";

/** What the connect form asks for. A provider task adds its description here, and no form. */
export type ProviderForm = Readonly<{
  baseUrl: string;
  /** A suggestion only: the user can enter a newer one. */
  suggestedModel: string;
  /** Where the user makes a key. */
  keyPage: string;
}>;

/** Null: this version has no adapter or no form for it, so it cannot be chosen. */
export const PROVIDER_FORMS: Readonly<Record<ProviderType, ProviderForm | null>> = {
  openai: {
    baseUrl: FIXED_ORIGINS.openai,
    suggestedModel: "gpt-6.2-sol",
    keyPage: "https://platform.openai.com/api-keys",
  },
  anthropic: null,
  gemini: null,
  compatible: null,
  ollama: null,
};
