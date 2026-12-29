import { common } from "./common";
import type { Draft, DRAFT_TONES } from "@/shared/messaging/contracts";

const angles = {
  insight: "Add insight",
  question: "Ask a question",
  counterpoint: "Offer a counterpoint",
} as const satisfies Record<Draft["angle"], string>;

/** SP1 and the drafts. The rest is filled by the tasks of this area. */
export const drafting = {
  title: "Draft a comment or reply",
  help: "Select a post's text on LinkedIn, right-click and choose Use selection in Luddy. Or paste it here.",
  task: { name: "What do you want to write?", comment: "A comment", reply: "A reply" },
  postText: "Post text",
  postTextMissing: "Add the post text first.",
  replyTarget: "Comment you are replying to",
  replyTargetMissing: "Add the comment you are replying to.",
  otherComments: "Other visible comments",
  otherCommentsHelp: "Leave an empty line between two comments.",
  samplesLeftOut: "Your writing samples were left out to make room.",
  /** The page beside the panel. */
  page: {
    unrecognised:
      "Luddy does not recognise this page. LinkedIn may have changed. You can still select or paste text here.",
    messaging: "Luddy is off on LinkedIn pages with private messages.",
    selectionDiscarded:
      "Luddy is off on LinkedIn pages with private messages. The selected text was not used.",
  },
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
  copyFailed: common.copyFailed,
  notSaved: "This change was not saved. Copy the text to keep it.",
  /** Stands in a draft for an address that the user did not choose (AC-005d). */
  linkGap: "[add your own link]",
  /** While one draft is being changed, and after it. */
  adjusting: { shorten: "Making this draft shorter", tone: "Changing the tone of this draft" },
  adjusted: { shorten: "Shortened.", tone: "Tone changed." },
  tone: {
    name: "New tone",
    missing: "Choose a tone first.",
    options: {
      warmer: "Warmer",
      "more-direct": "More direct",
      "more-formal": "More formal",
      "more-casual": "More casual",
    } satisfies Record<(typeof DRAFT_TONES)[number], string>,
  },
  gap: {
    notice: ({ gap, count }: { gap: string; count: number }) =>
      count === 1
        ? `Fill one gap before you use this: ${gap}`
        : `Fill ${count} gaps before you use this: ${gap}`,
    left: "This draft still has a gap.",
  },
  quotesSample:
    "This draft may repeat words from one of your writing samples. Check it before you use it.",
  replaceEdits: "New drafts will replace your edits.",
  /** Text has come from another place while the user was writing. */
  replaceText: "The new text will replace yours.",
  discard: {
    question: "These drafts will be deleted. This cannot be undone.",
    done: "The drafts were deleted.",
    failed: "The drafts could not be deleted. Try again.",
  },
  buttons: {
    draftComments: "Draft comments",
    draftReplies: "Draft replies",
    newDrafts: "New drafts",
    shorter: "Shorter",
    changeTone: "Change tone",
    apply: "Apply",
    goToGap: "Go to it",
    fillGap: "Fill it in",
    copyAnyway: "Copy anyway",
    keepEditing: "Keep editing",
    keepText: "Keep my text",
    useNewText: "Use new text",
    replaceEdits: "Replace edits",
    discard: "Discard",
    keepDrafts: "Keep drafts",
    discardDrafts: "Discard drafts",
  },
} as const;
