/** The frame of the side panel, and SP3. */
export const panel = {
  /** In Chrome's right-click menu. */
  useSelection: "Use selection in Luddy",
  tabs: { name: "What to do", draft: "Draft", research: "Research" },
  setup: {
    consent: {
      title: "Luddy is off.",
      text: "It has not read anything. Review what it does, then decide.",
    },
    mode: {
      title: "Choose where Luddy appears.",
      text: "This decides what Luddy may access.",
    },
    connect: {
      title: "Connect an AI to start.",
      text: "Choose a cloud provider or a model on this computer.",
    },
  },
  ready: "Luddy is ready.",
  cannotReadTab: "Luddy could not read the work of this tab.",
  buttons: {
    consent: "Review and decide",
    mode: "Choose where it appears",
    connect: "Connect an AI",
  },
} as const;
