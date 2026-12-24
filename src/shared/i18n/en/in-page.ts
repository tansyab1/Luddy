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
  finish: {
    steps: ["Open LinkedIn.", "Find the Luddy control on a post.", "Choose Draft comments."],
    reload: "Reload LinkedIn tabs that are already open.",
  },
  trigger: {
    label: "Luddy",
    post: "Luddy: open for this post",
    reply: "Luddy: open for this reply",
  },
  buttons: {},
} as const;
