/** The destination line of ux-spec §6.3, as changed by RS-05. It is always shown in full. */
type Model = Readonly<{ model: string }>;

export const destination = {
  sendsTo: ({ place, model }: Model & { place: string }) => `Sends to ${place}, ${model}.`,
  sendsWithSearch: ({ place, model }: Model & { place: string }) =>
    `Sends to ${place}, ${model}, including its web search.`,
  staysOnDevice: ({ model }: Model) => `Stays on this device: Ollama, ${model}.`,
  runsOnDevice: ({ model, service }: Model & { service: string }) =>
    `Ollama, ${model}, runs on this device. Search queries leave it and go to ${service}.`,
  ollamaCloud: ({ model }: Model) => `Leaves this device: sends to Ollama's cloud, ${model}.`,
  ollamaElsewhere: ({ host }: { host: string }) => `Ollama at ${host}`,
  cannotConfirm: "Luddy cannot confirm that it stays on this device.",
  searchGoesTo: ({ service }: { service: string }) => `Search queries go to ${service}.`,
  claimsOnly: "No web search: claims only.",
  noProvider: "No AI connected. Nothing can be sent.",
  noModel: ({ provider }: { provider: string }) =>
    `${provider}: no model chosen. Nothing can be sent.`,
  buttons: { connect: "Connect an AI", chooseModel: "Choose a model" },
} as const;
