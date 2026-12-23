/** OB3, and the names that every screen uses. */
export const providers = {
  names: {
    openai: "OpenAI",
    anthropic: "Anthropic",
    gemini: "Google Gemini",
    compatible: "OpenAI-compatible",
    ollama: "Ollama",
  },
  connect: {
    help: "Luddy is free. A cloud AI charges you directly for what you use. A model on this computer is free to run but needs a capable machine. Not sure? If you already have an account with one of these, start there.",
    cloudGroup: "Cloud, uses your own account",
    ownGroup: "On this computer or your own endpoint",
    descriptions: {
      openai: "Cloud. Can also search the web for evidence.",
      anthropic: "Cloud. Can also search the web for evidence.",
      gemini:
        "Cloud. Evidence needs a separate search key. Google requires paid services in the EEA, Switzerland and the UK; elsewhere, content on its unpaid service may be reviewed by people.",
      compatible:
        "Any service that uses the same format. Requires HTTPS unless it runs on this computer.",
      ollama:
        "Runs on this computer. Text stays here unless you pick one of Ollama's cloud models.",
    },
    notYet: "Not in this version yet.",
    key: "API key",
    keyMissing: "Enter your API key.",
    keySaved: ({ last4 }: { last4: string }) =>
      last4 === ""
        ? "A key is saved. Enter another one to replace it."
        : `A key that ends in ${last4} is saved. Enter another one to replace it.`,
    getKey: ({ provider }: { provider: string }) => `Get a key from ${provider}`,
    whereKey: ({ provider }: { provider: string }) =>
      `Sign in to your ${provider} account, create a key under API keys, and copy it here. ${provider} shows it only once.`,
    keyStorage: "Key storage",
    keepStored: "Keep on this device, encrypted",
    keepForSession: "Forget when Chrome closes",
    keyNote: "Encryption does not protect against malware or someone using your unlocked browser.",
    model: "Model",
    modelMissing: "Enter a model.",
    testing: ({ provider }: { provider: string }) => `Testing the connection to ${provider}`,
    testNote:
      "The test sends a short fixed message and no LinkedIn content. It may cost a fraction of a cent on a paid account.",
    connected: ({ model }: { model: string }) => `Connected. ${model} replied.`,
    notSaved: "Luddy could not save this, so nothing was sent.",
    skipNote: "Luddy cannot draft or research until an AI is connected.",
  },
  buttons: {
    testConnection: "Test connection",
    skip: "Skip for now",
  },
} as const;
