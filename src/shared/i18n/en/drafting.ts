import type { Draft } from "@/shared/messaging/contracts";

const angles = {
  insight: "Add insight",
  question: "Ask a question",
  counterpoint: "Offer a counterpoint",
} as const satisfies Record<Draft["angle"], string>;

/** SP1 and the drafts. The rest is filled by the tasks of this area. */
export const drafting = {
  title: "Draft a comment or reply",
  help: "Select a post's text on LinkedIn, right-click and choose Use selection in Luddy. Or paste it here.",
  postText: "Post text",
  postTextMissing: "Add the post text first.",
  writing: ({ provider, model }: { provider: string; model: string }) =>
    `Writing three drafts with ${provider}, ${model}`,
  ready: "Three drafts are ready.",
  /** The heading above the drafts, so that they are not mistaken for the post now on screen. */
  draftsFor: ({ excerpt }: { excerpt: string }) => `Drafts for “${excerpt}”`,
  angles,
  /** Names the field of a draft for screen readers. */
  draftName: ({ angle }: { angle: string }) => `Draft: ${angle}`,
  copied: {
    page: "Copied",
    panel: "Copied. Paste it into LinkedIn's comment box.",
  },
  copyFailed: "Copying did not work. The text is selected: press Ctrl+C or Command+C.",
  notSaved: "This change was not saved. Copy the text to keep it.",
  /** Stands in a draft for an address that the user did not choose (AC-005d). */
  linkGap: "[add your own link]",
  buttons: { draftComments: "Draft comments" },
} as const;
