/** Only in builds with in-page mode (RS-21). */
export const inPage = {
  mode: {
    title: "In LinkedIn's page",
    description:
      "Drafts appear next to the comment box, and you can insert them. Research opens in the side panel. Chrome will ask for access to linkedin.com. Higher account risk: LinkedIn's rules prohibit adding elements to its pages.",
    waiting: "Waiting for Chrome's permission prompt",
    denied:
      "Chrome did not give Luddy access to linkedin.com, so in-page mode is off. Try again, or choose Side panel only.",
  },
  buttons: {},
} as const;
