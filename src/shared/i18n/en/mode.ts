/** OB2, without the words about in-page mode: those must not be in a build that leaves it out. */
export const mode = {
  sidePanel: {
    title: "Side panel only",
    description:
      "Luddy adds nothing to LinkedIn's page and has no standing access to it. You select or paste text, and copy drafts yourself. Lower account risk, but not none: copying content into an AI tool may still break the rules.",
  },
  onlyChoice: "This version of Luddy works in the side panel only.",
  choiceMissing: "Choose where Luddy should appear.",
  notSaved: "Saving did not finish. Continue to try again.",
  notChanged: "Saving did not finish. Choose Save choice to try again.",
  buttons: { save: "Save choice" },
} as const;
