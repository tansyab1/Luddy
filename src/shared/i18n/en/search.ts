/** ST2. The names of the search services come from their descriptions (R-030). */
type Name = Readonly<{ service: string }>;

export const search = {
  inUse: "Search source in use",
  options: {
    native: "Your AI provider's own search",
    service: ({ service }: Name) => `${service}, with your own key`,
    none: "No search: list claims only",
  },
  goesTo: ({ service }: Name) => `Queries go to ${service}, which may charge you for each search.`,
  sendsNothing: "Luddy sends no search queries.",
  noOwnSearch: "Only OpenAI and Anthropic include search in Luddy.",
  empty: "No search source. Research will list claims without checking them.",
  untilTested: "Luddy goes on with the source that it had until a test works.",
  pricing: ({ service }: Name) => `See ${service}'s prices`,
  keyTitle: ({ service }: Name) => `${service} key`,
  testing: ({ service }: Name) => `Testing ${service}`,
  testNote: "The test asks for your account's usage. It sends no search and no LinkedIn content.",
  connected: ({ service }: Name) => `Connected. Research now searches with ${service}.`,
  removal: {
    title: ({ service }: Name) => `Remove the ${service} key?`,
    body: "It will be deleted from this device. Research will list claims without checking them.",
    /** While another source is in use. */
    bodyUnused: "It will be deleted from this device.",
    confirm: ({ service }: Name) => `Remove ${service} key`,
  },
  buttons: { saveAndTest: "Save and test", removeKey: "Remove key" },
} as const;
