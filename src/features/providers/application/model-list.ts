/** The list of installed models, which the form of Ollama offers before there is anything to test. */
import { timeLimit } from "@/shared/config/time-limits";
import { LABEL_MAX_CHARS, MODELS_MAX_COUNT, type ResponseData } from "@/shared/messaging/contracts";
import { AppFailure } from "@/shared/messaging/errors";
import { allowedAddress } from "@/shared/net/address-rules";
import { providerFailure } from "../domain/errors";
import type { CallContext, ModelInfo } from "../domain/provider";

type ListModels = (context: CallContext) => Promise<readonly ModelInfo[]>;

const noKey = () => Promise.reject(new Error("Ollama gets no key"));
const noAnswer = () => providerFailure("ollama", { code: "E11", reason: "time_limit" });

export const createModelList =
  (list: ListModels) =>
  async ({ baseUrl }: { baseUrl: string }): Promise<ResponseData<"settings.list-models">> => {
    if (!allowedAddress(baseUrl)) throw new AppFailure({ code: "E9", reason: "address_refused" });
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(noAnswer()),
      timeLimit("LOCAL_CHECK_TIMEOUT_MS"),
    );
    const { signal } = controller;
    const question = { model: "", baseUrl, signal, withKey: noKey } as const;
    try {
      const models = await list({ ...question, modelFact: "unknown", jsonMode: null });
      const named = models.filter(({ name }) => name.length <= LABEL_MAX_CHARS);
      return { models: named.slice(0, MODELS_MAX_COUNT) };
    } finally {
      clearTimeout(timer);
    }
  };
