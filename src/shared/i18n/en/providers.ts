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
    /** The first sentence about evidence is not true in a build without a search service (AC-030a). */
    geminiWithoutSearch:
      "Cloud. Google requires paid services in the EEA, Switzerland and the UK; elsewhere, content on its unpaid service may be reviewed by people.",
    claimsOnly: "Luddy lists claims but does not check them.",
    key: "API key",
    keyMissing: "Enter your API key.",
    keySaved: ({ last4 }: { last4: string }) =>
      last4 === ""
        ? "A key is saved. Enter another one to replace it."
        : `A key that ends in ${last4} is saved. Enter another one to replace it.`,
    /** The key was entered, and the last test did not work. */
    keyTried: ({ last4 }: { last4: string }) =>
      `${last4 === "" ? "The key that you entered last" : `The key that ends in ${last4}`} has not worked yet. The next test uses it again, unless you enter another one.`,
    keyInUse: "Until a test works, Luddy goes on with the setup that it had.",
    keyElsewhere: "The key was saved for another address. Enter the key for this one.",
    getKey: ({ provider }: { provider: string }) => `Get a key from ${provider}`,
    whereKey: ({ provider }: { provider: string }) =>
      `Sign in to your ${provider} account, create a key under API keys, and copy it here. ${provider} shows it only once.`,
    whereGeminiKey:
      "Sign in to your Google account, create a key under API keys, and copy it here.",
    keyStorage: "Key storage",
    keepStored: "Keep on this device, encrypted",
    keepForSession: "Forget when Chrome closes",
    keyNote: "Encryption does not protect against malware or someone using your unlocked browser.",
    model: "Model",
    modelMissing: "Enter a model.",
    chooseModel: "Choose a model.",
    baseUrl: "Base URL",
    baseUrlHelp: "The address up to the version, for example https://api.example.com/v1.",
    address: "Address",
    addressProblems: {
      incomplete: "Enter a full address that starts with https://.",
      "needs-https": "Plain HTTP works only for this computer. Use https:// instead.",
      extras: "Leave out user names, passwords and everything from # on.",
      linkedin: "Luddy sends nothing to LinkedIn. Enter your AI's address.",
    },
    /** RS-04 */
    unknownContext:
      "Luddy cannot see how much text this server accepts and assumes 8,192 tokens. A server set lower may cut the text without saying so. Set its context size to 8,192 or more.",
    /** RS-01 */
    isOllama: "This address is Ollama. Set it up under Ollama instead.",
    testing: ({ provider }: { provider: string }) => `Testing the connection to ${provider}`,
    testNote:
      "The test sends a short fixed message and no LinkedIn content. It may cost a fraction of a cent on a paid account.",
    connected: ({ model }: { model: string }) => `Connected. ${model} replied.`,
    notSaved: "Luddy could not save this, so nothing was sent.",
    models: {
      help: "Luddy asks Ollama which models are installed. It sends no text for this.",
      finding: "Looking for installed models",
      none: "Ollama is running but has no models. Install one, then choose Check again.",
      inCloud: ({ model }: { model: string }) => `${model} (Ollama's cloud)`,
      cloudNote: "This model runs in Ollama's cloud. Text leaves this device.",
      elsewhereNote: "This Ollama is on another computer. Text leaves this device.",
    },
    skipNote: "Luddy cannot draft or research until an AI is connected.",
  },
  /** E12: Ollama refuses the address of this extension (R-021). */
  originFix: {
    title: "Allow Luddy in Ollama",
    intro: "Give Ollama this setting. It allows Luddy and nothing else.",
    setting: "setting",
    existing:
      "If OLLAMA_ORIGINS already has a value, keep it: add a comma after it, then Luddy's address.",
    warning: "Do not allow all extensions: that would let any of them use your models.",
    systems: "Your operating system",
    macOS: {
      name: "macOS",
      look: "Open Terminal and see if there is a value already.",
      set: "Set the value.",
      restart: "Quit Ollama from the menu bar, then open it again.",
    },
    windows: {
      name: "Windows",
      quit: "Quit Ollama from the taskbar.",
      open: "Open Settings, search for environment variables, and choose the ones for your account.",
      set: "Add or edit the variable OLLAMA_ORIGINS. Enter this value, then choose OK.",
      restart: "Start Ollama again from the Start menu.",
    },
    linux: {
      name: "Linux",
      open: "Open the settings of the service. A value that is already there is in this file.",
      set: "Add these lines and save.",
      restart: "Load the settings and restart Ollama.",
    },
    command: ({ step }: { step: number }) => `command of step ${step}`,
  },
  buttons: {
    setUpOllama: "Set up Ollama",
    findModels: "Find installed models",
    checkAgain: "Check again",
    testConnection: "Test connection",
    skip: "Skip for now",
  },
} as const;
