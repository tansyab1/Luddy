type Item = Readonly<{ item: string }>;
type Provider = Readonly<{ provider: string }>;

/** ST5. `names` stand in the list, `items` inside a sentence. */
export const data = {
  stored: "Stored on this device",
  nothing: "Nothing stored",
  deleting: "Deleting",
  names: {
    keys: "AI keys",
    key: ({ provider }: Provider) => `${provider} key`,
    searchKey: "Search key",
    settings: "Provider and app settings",
    voice: "Voice profile",
    consent: "Consent",
    usage: "Usage counts",
    activation: "First drafts",
    installTime: "Install time",
  },
  items: {
    key: ({ provider }: Provider) => `${provider} key`,
    searchKey: "search key",
    settings: "provider and app settings",
    voice: "voice profile",
    consent: "consent",
    usage: "usage counts",
    activation: "first drafts entry",
    installTime: "install time",
  },
  reasons: {
    key: "If you delete it, this provider stops working.",
    triedKey: "Luddy does not use it, so deleting it changes nothing else.",
    searchKey: "If you delete it, Research lists claims only.",
    settings:
      "If you delete them, setup asks again. Saved keys stay until you delete them. Keys that you only tried are deleted too.",
    voice: "If you delete it, drafts use the defaults.",
    consent: "If you delete it, Luddy turns off at once.",
    usage: "They hold no content. If you delete them, the counts restart.",
    activation: "If you delete it, it stays “not recorded”.",
    installTime: "Used once to work out the line above. It is never exported.",
    installTimeOpen:
      "Used once to work out the line above. It is never exported. If you delete it now, that line cannot be worked out.",
  },
  values: {
    ofService: ({ service, words }: Readonly<{ service: string; words: string }>) =>
      `${service}: ${words.charAt(0).toLowerCase()}${words.slice(1)}`,
    /** Entered, but no test has worked with it, so Luddy does not use it. */
    triedKey: ({ last4 }: Readonly<{ last4: string }>) =>
      last4 === "" ? "Tried, not saved" : `Tried, not saved: ends in ${last4}`,
    triedDamagedKey: "Tried, not saved: damaged",
    voice: "Saved",
    consent: ({ date }: Readonly<{ date: string }>) => `Agreed on ${date}`,
    noticeAccepted: "Search notice accepted",
    noticeOpen: "Search notice not accepted yet",
    activation: {
      yes: "First drafts within 24 hours: yes",
      no: "First drafts within 24 hours: no",
      unset: "First drafts within 24 hours: not recorded yet",
      deleted: "Not recorded",
    },
  },
  settings: {
    active: "AI in use",
    noneActive: "None",
    other: "Also set up",
    tried: "Tried, not saved",
    mode: "Appears in",
    noMode: "Not chosen",
    search: "Evidence search",
    provider: ({ provider, model, address }: Provider & { model: string; address: string }) =>
      `${provider}, ${model}, ${address}`,
  },
  events: {
    installed: "Installed",
    provider_connected: "Connection tests that worked",
    suggestions_shown: "Sets of drafts shown",
    research_shown: "Research results shown",
    draft_inserted: "Sets used by inserting",
    draft_copied: "Sets used by copying",
    request_completed: "Requests completed",
    request_failed: "Requests failed or cancelled",
  },
  damaged: "This entry is damaged and cannot be read. Delete it.",
  notStored: {
    name: "Posts, drafts and research",
    text: "Not stored. They are kept in memory and cleared when you close the browser.",
  },
  removal: {
    title: ({ item }: Item) => `Delete your ${item}?`,
    deleted: ({ item }: Item) => `Deleted: ${item}.`,
    failed: ({ item }: Item) =>
      `The ${item} could not be deleted. Try again. If it fails again, removing Luddy from Chrome deletes its data.`,
  },
  agreed: {
    title: "What you agreed to",
    since: ({ date }: Readonly<{ date: string }>) => `You agreed on ${date}.`,
    missing: "You have not agreed, so Luddy is off.",
  },
  withdrawal: {
    title: "Withdraw consent?",
    text: "Luddy will stop reading at once. Your settings stay until you delete them.",
    done: "Consent withdrawn. Luddy is off.",
    failed: "Your consent could not be withdrawn. Try again.",
  },
  everything: {
    title: "Delete everything",
    text: "Deletes all that is listed above, all drafts and research, and the site access that you gave Luddy. Luddy then starts as if it were new.",
    question: "Delete everything Luddy stores?",
    list: "This will be deleted:",
    access: "Site access that you gave Luddy",
    session: "Drafts and research in memory",
    failed:
      "Not everything could be deleted. Try again. If it fails again, removing Luddy from Chrome deletes its data.",
    done: "Everything was deleted. Luddy is back to its first-run state.",
  },
  buttons: {
    delete: "Delete",
    deleteItem: ({ item }: Item) => `Delete ${item}`,
    view: "View",
    withdraw: "Withdraw consent",
    deleteAll: "Delete everything",
  },
} as const;
