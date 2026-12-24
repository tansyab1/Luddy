import { HAS_GEMINI } from "@/shared/config/build-parts";
import type { ProviderType } from "@/shared/messaging/errors";
import { FIXED_ORIGINS, GEMINI_ORIGIN } from "../domain/addresses";

/** What the connect form asks for. A provider adds its description here, and no form. */
export type ProviderForm = Readonly<{
  /** `own`: the user enters it. `start` is what stands there first. */
  address: Readonly<{ kind: "fixed" | "own"; start: string }>;
  key: "required" | "optional" | "none";
  /** Where the user makes a key. Null: Luddy cannot know, or there is none. */
  keyPage: string | null;
  /** A suggestion only: the user can enter a newer one. */
  suggestedModel: string;
  /** The model is chosen from the ones that are installed. */
  hasModelList: boolean;
}>;

const cloud = (start: string, suggestedModel: string, keyPage: string): ProviderForm => ({
  address: { kind: "fixed", start },
  key: "required",
  keyPage,
  suggestedModel,
  hasModelList: false,
});

/** Null: this build leaves the provider out, so it is not offered. */
export const PROVIDER_FORMS: Readonly<Record<ProviderType, ProviderForm | null>> = {
  openai: cloud(FIXED_ORIGINS.openai, "gpt-6.2-sol", "https://platform.openai.com/api-keys"),
  anthropic: cloud(
    FIXED_ORIGINS.anthropic,
    "claude-opus-5-6",
    "https://platform.claude.com/settings/keys",
  ),
  gemini: HAS_GEMINI
    ? cloud(GEMINI_ORIGIN, "gemini-4-carbon", "https://aistudio.google.com/api-keys")
    : null,
  compatible: {
    address: { kind: "own", start: "" },
    key: "optional",
    keyPage: null,
    suggestedModel: "",
    hasModelList: false,
  },
  ollama: {
    address: { kind: "own", start: "http://127.0.0.1:11434" },
    key: "none",
    keyPage: null,
    suggestedModel: "",
    hasModelList: true,
  },
};
