/** ST1. */
export const providerSettings = {
  inUse: "In use now",
  drafts: "Drafts",
  research: "Research",
  configured: "Your providers",
  add: "Add a provider",
  empty: "No AI connected. Luddy cannot draft or research yet.",
  /** After the active one was removed (AC-019d). */
  noneActive: "No AI is in use. Choose “Use this” beside the one that you want.",
  active: "Active",
  notTested: "Not tested",
  places: {
    cloud: "Cloud",
    device: "On this device",
    elsewhere: "Another computer",
    unknown: "Not confirmed",
  },
  model: "Model",
  key: "Key",
  keys: {
    stored: ({ last4 }: { last4: string }) => (last4 === "" ? "Saved" : `Saved, ends in ${last4}`),
    session: "Forgotten when Chrome closes",
    none: "No key is saved.",
    gone: "Enter your key again. You chose not to store it.",
    damaged: "This key is damaged and cannot be read. Delete it and add it again.",
  },
  tried: ({ model, last4 }: { model: string; last4: string | null }) => {
    const ending = last4 ? ` that ends in ${last4}` : "";
    const key = last4 === null ? "" : ` with a key${ending}`;
    return `You also entered ${model}${key}. It has not passed a test, so Luddy does not use it.`;
  },
  notChanged: "Luddy could not change this. Try again.",
  removal: {
    title: ({ provider }: { provider: string }) => `Remove ${provider}?`,
    body: "Its key and model choice will be deleted from this device.",
    confirm: ({ provider }: { provider: string }) => `Remove ${provider}`,
    failed: "Luddy could not remove everything. Try again.",
  },
  buttons: {
    use: "Use this",
    edit: "Edit",
    remove: "Remove",
    connect: "Connect an AI",
    add: "Add a provider",
    enterKey: "Enter key",
    deleteKey: "Delete key",
    discard: "Discard this change",
  },
} as const;
