/** FR-27: drafts from what the research found. In the side panel only. */
export const findings = {
  title: "Choose the findings that the drafts may use",
  use: ({ number }: Readonly<{ number: number }>) => `Use claim ${number} in the drafts`,
  links: "Include source links",
  linksHelp: "Adds the first source of each finding below each draft.",
  linksLeftOut: ({ count }: Readonly<{ count: number }>) =>
    count === 1
      ? "1 source link was left out because it does not fit."
      : `${count} source links were left out because they do not fit.`,
  noneChosen: "Choose at least one finding.",
  buttons: {
    use: "Use findings in a comment",
    draft: ({ count }: Readonly<{ count: number }>) => {
      if (count === 0) return "Draft with findings";
      return count === 1 ? "Draft with 1 finding" : `Draft with ${count} findings`;
    },
  },
} as const;
