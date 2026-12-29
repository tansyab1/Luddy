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
  /** ST4 */
  settings: {
    accessGiven: "Access to linkedin.com: yes",
    noAccess: "Access to linkedin.com: none",
    removing: "Removing access",
    accessKept:
      "Chrome still lists access to linkedin.com. Remove it in Chrome's extension settings.",
    paused: "In-page mode is paused because Chrome no longer gives access.",
  },
  finish: {
    steps: ["Open LinkedIn.", "Find the Luddy control on a post.", "Choose Draft comments."],
    reload: "Reload LinkedIn tabs that are already open.",
  },
  /** SP2 without a text. */
  researchEmpty: "Choose Research this post on a LinkedIn post, or select or paste its text here.",
  trigger: {
    label: "Luddy",
    post: "Luddy: open for this post",
    reply: "Luddy: open for this reply",
    kept: "Luddy, drafts kept",
  },
  /** IP2 */
  card: {
    region: "Luddy drafts",
    title: { post: "Comment on this post", reply: "Reply to this comment" },
    reading: "Reading visible text",
    notLoaded: "Luddy could not load this card. Close it and try again.",
    noAnswer: "Luddy did not answer. Reload this page, then open Luddy again.",
    notOpened: "That did not open. Choose Luddy in Chrome's toolbar.",
    noProvider: "Connect an AI to use Luddy.",
    researchOpened: "Research opened in the side panel",
    gone: "Luddy can no longer find this post on the page.",
    noText: "This post has no text that Luddy can read.",
    shortened:
      "Using visible text only. This post is shortened on the page. Open it fully with LinkedIn's own link, then choose Read again.",
    textOnly: "Luddy reads text only. It has not seen the image, video or document.",
    noPost: "The original post is not visible, so drafts use this thread only.",
    replyingTo: ({ excerpt }: { excerpt: string }) => `Replying to: “${excerpt}”`,
    editsElsewhere:
      "This tab has other drafts that you edited. Keep or discard them in the side panel first.",
    /** R-010 */
    target: {
      needed:
        "Which comment are you answering? Select its text on the page, then choose Use selection.",
      empty: "No text is selected. Select the comment first.",
      note: "Selected text is sent as it is, including any names.",
      copyOnly:
        "Luddy cannot tell which reply box belongs to the comment you selected. Copy the draft and paste it yourself.",
    },
    /** R-007 */
    insert: {
      closed:
        "Open the comment box on this post first, then choose Insert. Luddy does not open it for you.",
      hasText: "The comment box already has text.",
      failed:
        "Luddy could not reach the comment box. Your draft is safe. Copy it and paste it yourself.",
      done: "Inserted. Check it, then post it with LinkedIn's button.",
    },
  },
  buttons: {
    allowAccess: "Allow access",
    sidePanelOnly: "Use side panel only",
    openSetup: "Open setup",
    openSidePanel: "Open the side panel",
    readAgain: "Read again",
    research: "Research this post",
    showSent: "Show text to send",
    hideSent: "Hide text to send",
    changeTarget: "Change comment",
    useSelection: "Use selection",
    insert: "Insert",
    insertAnyway: "Insert anyway",
    addAfter: "Add after it",
    replace: "Replace it",
    showDrafts: "Show drafts",
  },
} as const;
