import { HAS_IN_PAGE } from "@/shared/config/build-parts";

/** OB1. The points are also shown in the settings. Each build says only what it can do (R-030). */
export const onboarding = {
  disclosure: {
    intro:
      "Luddy helps you understand public LinkedIn posts and draft your own replies. Please read these five points first.",
    points: [
      {
        title: "What Luddy reads",
        text: HAS_IN_PAGE
          ? "When you open Luddy on a post, it reads that post and the comments you can see. It does not read in the background, private messages or profiles. In side-panel-only mode it reads only text you select or paste."
          : "Luddy reads only the text you select or paste. It does not read in the background, private messages or profiles.",
      },
      {
        title: "Where the text goes",
        text: "To the AI you choose, and nowhere else unless you add web search. A cloud AI receives the text on its servers under its own terms. A model on this computer keeps the text here. If you use web search, search queries go to the search service. Luddy has no server and sends nothing to its makers. On this device it keeps your settings, the install time and simple usage counts without any content. You can see and delete them.",
      },
      {
        title: "The risk to your LinkedIn account",
        text: "LinkedIn's rules do not allow extensions that copy its content or add things to its pages, even when you stay in control. LinkedIn looks for such extensions. It could restrict your features or your account. Luddy is not approved by or connected to LinkedIn.",
      },
      {
        title: "Other people's names",
        text: HAS_IN_PAGE
          ? "Luddy removes author and commenter names from the page details before sending. Names written inside a post or comment may still be sent. Text you select or paste is sent as it is."
          : "Text you select or paste is sent as it is, including any names.",
      },
      { title: "You must be 18 or older", text: "Luddy is for adults only." },
    ],
    canWithdraw: "You can read this again or withdraw at any time in Settings, Privacy and data.",
    declined:
      "Luddy is off. It has read nothing and will not. You can come back from the Luddy button in Chrome's toolbar, or remove Luddy from Chrome's extensions page.",
    notSaved: "Your choice could not be saved, so Luddy is still off. Try again.",
  },
  buttons: {
    agree: "I am 18 or older and I agree",
    decline: "Not now",
    reviewAgain: "Review again",
  },
} as const;
