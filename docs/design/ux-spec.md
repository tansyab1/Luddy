# UX Specification — Luddy

| Field | Value |
|---|---|
| Owner (UX) | UX designer (BMAD UX role); the project owner confirms the assumptions in §9 |
| Status | In review |
| Inputs | `docs/product/prd.md` v0.2, `docs/product/brief.md`, `docs/idea.md`, `docs/reports/gates/product.md` |
| Design files | Code-first. No Figma file. Visual system: `docs/design/design-system.md`; tokens: `design/tokens.json`; accessibility: `docs/design/accessibility.md` |

## 1. UX principles
1. **A note in the margin, not a second feed.** One small control until asked. Luddy adds nothing else to LinkedIn. (unobtrusive)
2. **Show where text goes before it goes.** Opening Luddy reads the post; a second, clearly labelled action sends it. The destination sits above that action. (credible)
3. **Evidence is as visible as the verdict.** Sources are never behind a click, and "we do not know" is a complete answer. (credible)
4. **The person decides and the person posts.** Drafts are editable, gaps are pointed out, and nothing is overwritten or submitted by Luddy. (thoughtful)
5. **Every stop has a next step.** Errors keep the user's work and name one fix. Copy and the side panel are always there. (thoughtful)

## 2. Information architecture
```
Luddy
├── In LinkedIn's page (in-page mode only)
│   ├── IP1 Luddy trigger, one per supported post or comment box
│   └── IP2 Draft card (comment or reply)
├── Browser side panel (both modes)
│   ├── SP1 Draft tab
│   ├── SP2 Research tab: research and fact-check
│   └── SP3 Setup needed (replaces the tabs until consent and an AI exist)
└── Extension pages (browser tab)
    ├── First run
    │   ├── OB1 Before you start: disclosure and consent
    │   ├── OB2 Where Luddy appears: mode choice
    │   ├── OB3 Connect an AI
    │   └── OB4 Your voice (optional) and finish
    └── Settings
        ├── ST1 AI providers
        ├── ST2 Evidence search
        ├── ST3 Your voice
        ├── ST4 Where Luddy appears
        └── ST5 Privacy and data (includes the disclosure and usage summary)
```

**Which surface shows what**

| Task | In-page mode | Side-panel-only mode |
|---|---|---|
| Comment and reply drafts (J1, J2) | IP2, next to the comment box. SP1 is the fallback if the page is not recognised | SP1 |
| Research and fact-check (J3) | **SP2, the side panel** (PRD assumption A2) | SP2 |
| Text source | The chosen post, read when the user opens Luddy on it | Selected or pasted text |
| Using a draft | Insert or Copy | Copy |

**Ways in**

| Entry | Result |
|---|---|
| Install | Opens OB1 in a tab, once |
| Toolbar button or `Alt+Shift+L` (can be changed in Chrome) | Opens the side panel on the last used tab |
| Select text, right-click, "Use selection in Luddy" | Opens the side panel with the selection filled in. Nothing is sent |
| Luddy trigger in the page | Opens the draft card (IP2) |
| "Research this post" in the draft card | Opens the side panel on Research with the post filled in |

## 3. User flows
### J1 — Comment suggestions
```mermaid
flowchart TD
  A[Post in view] --> M{Mode?}
  M -->|In-page| B[Activate Luddy trigger IP1]
  B --> C[Card opens: post read, destination shown]
  M -->|Side panel only| P[Select or paste text into SP1]
  P --> C2[Text and destination shown]
  C --> D[Draft comments]
  C2 --> D
  D --> L[Loading, can cancel]
  L -->|ok| E[3 labelled drafts]
  L -->|error| X[What happened and next step] --> D
  L -->|cancel| Y[Cancelled, nothing kept from this request] --> D
  E --> F[Edit, Shorter, Change tone, New drafts]
  F --> G{Gap left to fill?}
  E --> G
  G -->|yes| W[Warn and point to the gap] --> F
  G -->|no, or use anyway| U{Insert or Copy?}
  U -->|Copy| K[Copied]
  U -->|Insert, comment box closed| O[Ask the user to open the comment box] --> U
  U -->|Insert, box empty| I[Text placed in the box]
  U -->|Insert, box has text| R[Add after, Replace or Cancel] --> I
  U -->|Insert fails| K
  I --> Z[User checks it and posts with LinkedIn's own button]
  K --> Z
```
Alternative paths: text is shortened by LinkedIn's "see more" → notice "Using visible text only" before sending. Page not recognised → no trigger; the side panel explains and accepts selected or pasted text.

### J2 — Reply suggestions
```mermaid
flowchart TD
  A[User opens LinkedIn's reply box] --> B[Activate the trigger beside it]
  B --> T{Target comment certain?}
  T -->|yes| C[Card: Replying to, with excerpt]
  T -->|no| S[Ask user to select the comment text] --> S2[Use selection] --> C
  C --> D[Draft replies] --> E[3 labelled drafts]
  E --> F[Same edit, insert and copy path as J1]
  P[Side panel only: choose A reply, supply post and comment] --> D
```
Alternative paths: wrong target → "Change" returns to the selection step. No parent post visible → notice "The original post is not visible, so drafts use this thread only".

### J3 — Research and fact-check
```mermaid
flowchart TD
  A[Research this post, or text in SP2] --> B{Search source set up?}
  B -->|yes, first use| N[Notice: search queries leave the device and may cost money]
  N -->|Search and check| R
  N -->|List claims only| Q
  B -->|yes, notice seen| R[Loading: summary, claims, then sources]
  B -->|no| Q[Claims only: Not verified, with suggested queries]
  R -->|ok| V[Summary, claims with status and sources, opinions]
  R -->|some claims fail| H[Finished claims stay, others show Try again]
  R -->|nothing to check| O[No checkable claims, opinions listed]
  R -->|error| X[What happened and next step]
  V --> S[Open a source in a new tab]
  V --> F[Could: use chosen findings in a comment]
  Q --> K[Copy a query, or add a search source ST2]
```

### J4 — Understand risk, choose a mode, connect an AI
```mermaid
flowchart TD
  A[Install opens OB1] --> C{Agree?}
  C -->|Not now| OFF[Luddy is off. Can be resumed from the toolbar]
  C -->|I am 18 or older and I agree| M[OB2: choose a mode, none selected]
  M -->|In-page| P{Chrome asks for LinkedIn access}
  P -->|denied| M2[Explain; try again or choose side panel only] --> M
  P -->|allowed| AI[OB3: choose an AI]
  M -->|Side panel only, no site access| AI
  AI --> K[Enter key, endpoint or model] --> T[Test connection]
  T -->|error| E[Specific cause and fix] --> K
  T -->|ok| V[OB4: voice, optional] --> D[Ready: how to start]
```
Later: every choice can be changed in Settings. Withdrawing consent turns reading off at once. Deleting everything returns to OB1.

### J5 — Set voice
```mermaid
flowchart TD
  A[OB4 or ST3] --> B[Set any of tone, expertise, language, phrases to avoid, samples]
  B --> C{Valid?}
  C -->|no| E[Message at the field] --> B
  C -->|yes| S[Save voice] --> D[Saved. Used from the next draft]
  A --> K[Skip in first run] --> D2[Drafts use the post's language and a neutral tone]
  D --> X[Clear voice, after confirmation] --> A
```

## 4. Screen inventory
"✓" means the state is specified in §5. Widths are explained in §4.1.

| Screen ID | Name | Journeys | Primary action | States designed (default/loading/empty/error/partial) | Breakpoints |
|---|---|---|---|---|---|
| IP1 | Luddy trigger | J1, J2, J3 | Open Luddy | ✓ ✓ ✓ ✓ ✓ | Container below 96 / 96 px or more; viewports 768–1440 |
| IP2 | Draft card | J1, J2 | Draft, then Insert | ✓ ✓ ✓ ✓ ✓ | Container 280 / 400 / 560; viewports 768–1440 |
| SP1 | Side panel: Draft | J1, J2 | Draft, then Copy | ✓ ✓ ✓ ✓ ✓ | Panel 320 / 400 / 560 and wider |
| SP2 | Side panel: Research | J3 | Research | ✓ ✓ ✓ ✓ ✓ | Panel 320 / 400 / 560 and wider |
| SP3 | Side panel: setup needed | J4 | Continue setup | ✓ ✓ ✓ ✓ ✓ | Panel 320 and wider |
| OB1 | Before you start | J4 | Agree | ✓ ✓ ✓ ✓ ✓ | 320 / 768 / 1024 / 1440 |
| OB2 | Where Luddy appears | J4 | Continue | ✓ ✓ ✓ ✓ ✓ | 320 / 768 / 1024 / 1440 |
| OB3 | Connect an AI | J4 | Test connection | ✓ ✓ ✓ ✓ ✓ | 320 / 768 / 1024 / 1440 |
| OB4 | Your voice and finish | J5, J4 | Finish | ✓ ✓ ✓ ✓ ✓ | 320 / 768 / 1024 / 1440 |
| ST1 | AI providers | J4 | Save and test | ✓ ✓ ✓ ✓ ✓ | 320 / 768 / 1024 / 1440 |
| ST2 | Evidence search | J3, J4 | Save and test | ✓ ✓ ✓ ✓ ✓ | 320 / 768 / 1024 / 1440 |
| ST3 | Your voice | J5 | Save voice | ✓ ✓ ✓ ✓ ✓ | 320 / 768 / 1024 / 1440 |
| ST4 | Where Luddy appears | J4 | Save choice | ✓ ✓ ✓ ✓ ✓ | 320 / 768 / 1024 / 1440 |
| ST5 | Privacy and data | J4 | Delete | ✓ ✓ ✓ ✓ ✓ | 320 / 768 / 1024 / 1440 |

### 4.1 What each width means
| Width | Applies to | Behaviour |
|---|---|---|
| 320 | **Side panel at its narrowest**, and **extension pages** in a very narrow window or at 400% zoom | One column, margin column 24 px, buttons wrap, nothing scrolls sideways |
| 400 | Side panel at a comfortable width | Margin column 32 px; draft actions fit on one row where the text allows |
| 768 | **LinkedIn in a half-width window**, and **extension pages** | In-page card fills the width of the comment box's container. Extension pages: one column, at most 36rem |
| 1024 | LinkedIn in a full window, often with the side panel open, and extension pages | In-page card follows LinkedIn's centre column. Extension pages: settings navigation on the left, content on the right |
| 1440 | Full desktop window | The in-page card gets no wider than LinkedIn's centre column. Extension pages: content stays at most 1120 px wide, with the reading column at 36rem |

The in-page card and the side panel respond to **their own width** with container queries, never to the window. Chrome controls the side panel's real minimum width; 320 is our design floor, not a published Chrome figure.

## 5. Screen specs
Shared copy rules are in §7. Errors marked E1–E13 are defined once in §6.2 and used wherever a request can fail.

### IP1 — Luddy trigger
- Purpose: the only thing Luddy adds before use (FR-1). Never shown before consent, in side-panel-only mode, or on messaging pages.
- Layout: a 28 px high pill with the Luddy mark and the word "Luddy", in free space in or beside the comment box, or on the post when its comment box is closed. Below 96 px of free space it becomes the 28×28 mark. A post and its open comment box share one control; a reply box has its own.
- Components used: `LuddyTrigger` (Button).
- Content: visible label "Luddy". Accessible names: "Luddy: open for this post", "Luddy: open for this reply".
- States:

| State | What the user sees |
|---|---|
| Default | Outlined pill on Luddy's own opaque surface |
| Loading | Card opens with "Reading visible text" if reading takes more than 200 ms. The trigger itself does not spin |
| Empty | Supported post without text: the card opens and says so (IP2) |
| Error | Page not recognised, or no safe space: **no trigger**, and LinkedIn is untouched. The side panel explains |
| Partial | Drafts kept: label becomes "Luddy, drafts kept" (compact: a dot on the mark plus the same accessible name) |
| No AI connected | Trigger works; the card shows "Connect an AI to use Luddy" with "Open setup" |

- Interactions: hover fills with `accent`; press uses the same with no movement; activating it again closes the card.
- Responsive behaviour: depends on free space, not on the window. 768, 1024 and 1440 behave the same.
- Accessibility notes: native button in the natural tab order beside the comment box; `aria-expanded`.

### IP2 — Draft card
- Purpose: generate, edit and insert drafts without leaving the post or opening the side panel (FR-28).
- Layout: in the document flow directly below the comment box in use, or below the post's content if no box is open. The eye sees (1) the open draft, (2) Insert and Copy, (3) the other two angles. The header and destination line are quiet. Order: header (mark, "Luddy", target, Close) → destination line → notices → body → footer.
- Components used: Accordion `ledger`, Textarea `draft`, Button, Alert, RadioGroup (tone), Skeleton, `DestinationLine`, `FillInNotice`.
- States and content:

| State | Content and behaviour |
|---|---|
| Ready (default) | Title "Comment on this post" or "Reply to this comment", with a two-line excerpt. For replies: "Replying to: “…”" and "Change". The destination line for drafts, from §6.3, naming provider and model. Primary "Draft comments" / "Draft replies"; outline "Research this post", which opens the side panel and sends nothing. Nothing has been sent yet |
| Target needed | "Which comment are you answering? Select its text on the page, then choose Use selection." Button "Use selection". If nothing is selected: "No text is selected. Select the comment first." Below the button: "Selected text is sent as it is, including any names." |
| Partial context | Info notice, before sending: "Using visible text only. This post is shortened on the page. Open it fully with LinkedIn's own link, then choose Read again." Images, video and documents: "Luddy reads text only. It has not seen the image, video or document." |
| Loading | Within 200 ms: "Writing three drafts with (provider), (model)", three skeleton rows carrying the real angle labels, and "Cancel". After 10 s: "Still working. Local models can take longer." |
| Drafts | Three rows: **Add insight**, **Ask a question**, **Offer a counterpoint**. The first is open. Closed rows show the label and two lines. The open row has an editable field, then "Insert", "Copy", "Shorter", "Change tone". Footer: "New drafts" and "Luddy never posts for you." |
| Adjusting | Only that row is busy; the others stay usable. The previous version is one step away: "Shortened. Undo" |
| Change tone | Opens inline under the row: Warmer, More direct, More formal, More casual, then "Apply" |
| Edited, then New drafts | Inline: "New drafts will replace your edits." "Keep editing" / "Replace edits" |
| Fill-in needed | "Fill one gap before you use this: [your own example]" with "Go to it", which selects the gap. Insert or Copy while it remains: "This draft still has a gap." "Fill it in" (first) / "Insert anyway" or "Copy anyway" |
| Comment box closed | Insert shows: "Open the comment box on this post first, then choose Insert. Luddy does not open it for you." The draft and Copy stay |
| Box has text | Inline: "The comment box already has text." "Add after it", "Replace it", "Cancel", in that order. No option is preselected |
| Inserted | Card folds to one line: "Inserted. Check it, then post it with LinkedIn's button." with "Show drafts". Focus moves to the comment box |
| Copied | "Copied" beside the button for 4 s, also announced |
| Insert failed | "Luddy could not reach the comment box. Your draft is safe. Copy it and paste it yourself." Copy becomes the primary button |
| Empty | "This post has no text that Luddy can read." "Open the side panel" to paste text |
| Error | E1–E13 in the body. Drafts already shown stay visible below the error |
| Cancelled | "Cancelled. The provider may still charge for work already done." "Draft comments" |
| No AI | "Connect an AI to use Luddy." "Open setup" |

- Interactions: Close or Esc hides the card and keeps drafts in memory for this browser session; the trigger brings them back. If LinkedIn removes the comment box, drafts remain available in the side panel under "Kept drafts".
- Responsive behaviour (container width):

| Container | Behaviour |
|---|---|
| 280–399 | Insert and Copy on row 1; Shorter and Change tone on row 2. Header target text moves to its own line. If the comment box is narrower than 280, the card uses the width of the post or thread container |
| 400–559 | Margin column 32 px; the four actions share a row and wrap if needed |
| 560 and up | Four actions on one row: Insert and Copy on the left, adjustments on the right |

  In a 768, 1024 or 1440 window the container width decides the layout. Text at 200% zoom wraps; the draft field grows to 240 px and then scrolls.
- Accessibility notes: region "Luddy drafts"; no modal and no focus trap; row headers at heading level 3. Focus rules in `docs/design/accessibility.md` §3.

### SP1 — Side panel: Draft
- Purpose: the full J1 and J2 flow without touching LinkedIn's page (FR-18), and the fallback for in-page mode.
- Layout: header (mark, "Luddy", Settings) → tabs Draft / Research → text → text note → destination line (visible in every state) → action → results. The eye sees the text field first, then after a request the drafts.
- Components used: Tabs, RadioGroup, Textarea, Button, Accordion `ledger`, Alert, Skeleton, `SourceText`, `DestinationLine`.
- States and content:

| State | Content and behaviour |
|---|---|
| Empty (default first view) | "Draft a comment or reply". "Select a post's text on LinkedIn, right-click and choose Use selection in Luddy. Or paste it here." Choice "A comment" / "A reply" (comment preselected; it is a task type, not a consent). Fields: "Post text"; for replies "Comment you are replying to"; "Other visible comments (optional)". The text note from §6.4 is shown: "Public posts and comments only. Do not select or paste private messages. Selected or pasted text is sent as it is, including any names." |
| Ready | Fields filled by selection or paste. **The text note from §6.4 stays visible** under the fields, also when "Use selection in Luddy" opened this state directly. Then the destination line, then "Draft comments" or "Draft replies" |
| Loading | As IP2; text folds to a two-line excerpt with "Change" |
| Drafts | The same ledger as IP2 with **Copy as the primary action** and no Insert. After copying: "Copied. Paste it into LinkedIn's comment box." |
| Partial | "Only part of the text will be used. It is longer than this model can take. The first part will be sent." With "Edit text" |
| Error | Missing text: "Add the post text first." Missing comment: "Add the comment you are replying to." Requests: E1–E13 |
| Page not recognised | In in-page mode: "Luddy does not recognise this page. LinkedIn may have changed. You can still select or paste text here." |
| Messaging page | In in-page mode: "Luddy is off on LinkedIn messages." "Use selection in Luddy" there, in either mode, does not load the text: "Luddy is off on LinkedIn messages. The selected text was not used." This relies on the page address in Chrome's click data (§9). Pasted text cannot be tied to a page, so the text note covers it |
| Kept drafts | "Drafts for “excerpt”" with Copy and "Discard" |

- Interactions: switching tabs or browser tabs keeps the content. Drafts name the text they came from, so they are not mistaken for the post now on screen. Text is cleared when the browser session ends.
- Responsive behaviour: 320: one column, actions on two rows, margin column 24 px. 400: margin column 32 px. 560 and up: content stops at 36rem and stays left aligned.
- Accessibility notes: h1 "Luddy" in the header; tab list inside `main`, not a `nav`; h2 per tab; results region is announced.

### SP2 — Side panel: Research
- Purpose: understand a post and judge its claims without leaving LinkedIn. **Research appears here in both modes** (PRD A2; answers gate finding 3).
- Layout: header and tabs → source excerpt → destination line (visible in every state) → Summary → Claims ledger under one heavy rule → Opinions → footer note. The eye sees the claim status and claim, then its sources, then the summary.
- Components used: Tabs, Button, Alert, Skeleton, `SourceText`, `VerdictEntry`, `SourceList`, Checkbox (FR-27 only).
- **Verdict entry.** Margin: claim number. Body, in order: status icon and label; the claim as quoted from the post; one or two sentences of reason; "Sources" with every source used. A source shows its title as a link, then domain and date, or "date not shown". Sources are never collapsed. Links open in a new tab.
- States and content:

| State | Content and behaviour |
|---|---|
| Empty | "Check a post". "Choose Research this post on a LinkedIn post, or select or paste its text here." In side-panel-only mode the first option is left out. The text field and the text note from §6.4 are shown: "Public posts and comments only. Do not select or paste private messages. Selected or pasted text is sent as it is, including any names." |
| Ready | Excerpt and "Research this text". The destination line for research, from §6.3, sits directly above the button and names the provider, the model and the search service. **The text note from §6.4 is visible** whenever the text was selected or pasted, also when "Use selection in Luddy" opened this state directly |
| First search notice | "Before the first search. Luddy will turn claims into search queries and send them to (search service: OpenAI, Anthropic or Tavily). They may contain details from the post. Your provider or search account may charge for this." "Search and check" / "List claims only", equal size. Shown again only if the search service changes |
| Loading | Steps as text: "Reading the text", "Finding claims", "Searching for sources", "Comparing 2 of 5". Skeleton rows in ledger shape. "Cancel" |
| Results | "Summary": 2–4 neutral sentences. "Claims": count in words, for example "5 claims: 2 supported, 1 disputed, 2 insufficient evidence". No score and no overall verdict on the post or its author. "Opinions, not checked": quoted list. Always shown above the claims: "AI can be wrong. Open the sources before you rely on this." |
| Supported / Disputed / Mixed | Label, reason and at least one retrieved source. Reason for Disputed names the difference: "The source reports a fall of about 20 percent, not 50." |
| **Insufficient evidence** | Dashed question icon, "Insufficient evidence". "The search found nothing that settles this claim. That does not mean it is false." If pages were read: "Read but not conclusive" and those links. Then "Search it yourself" with a query and "Copy query". Same size and weight as other verdicts |
| **Claims only, no search source** | Info notice above the list: "Claims only. Luddy has no search source, so it cannot check these. A model's memory is not evidence." Each claim: `CircleDashed`, "Not verified", the claim, "Suggested search" and "Copy query". No reason and no verdict words. One action: "Add a search source" opens ST2 |
| Nothing to check | "No checkable claims in this text." The summary and opinions still show |
| Partial | Finished claims stay. Others: "Not checked. The search stopped before this claim." with "Check this claim". Shortened text: "Using visible text only" |
| Error | E1–E13. If the search fails but the model works: "Search is unavailable. Showing claims only." followed by the claims-only state |
| Cancelled | Finished claims stay, marked "Stopped at claim 3 of 5" |
| Messaging page | As SP1 |
| Use in a comment (FR-27, Could) | "Use findings in a comment" shows checkboxes on claims that have sources and "Include source links" (off). "Draft with 2 findings" opens drafts in IP2 if the post is still on the page, otherwise in SP1. With no findings chosen: "Choose at least one finding." Cut first if scope shrinks |

- Interactions: results name their post and stay when the user scrolls or changes tab. "Research again" is a user action and repeats the cost note.
- Responsive behaviour: 320: margin column 24 px; long titles and domains wrap; "Copy query" sits below the query. 400: margin column 32 px. 560 and up: 36rem maximum.
- Accessibility notes: ordered list; each entry has an h4 such as "Claim 2: Disputed"; progress is announced politely, once per step.

### SP3 — Side panel: setup needed
- Purpose: explain why the panel cannot work yet and lead to the right step.
- Layout: header, title, one sentence, one action. No disabled form behind it.
- Components used: Button, Alert, Skeleton.
- States and content:

| State | Content |
|---|---|
| Default, no consent | "Luddy is off." "It has not read anything. Review what it does, then decide." "Review and decide" → OB1 |
| Loading | Header plus two skeleton lines while settings are read; no layout shift |
| Empty, no AI | "Connect an AI to start." "Choose a cloud provider or a model on this computer." "Connect an AI" → OB3 |
| Error | "Luddy could not read its settings." "Try again" and "Open Privacy and data" to reset |
| Partial | Consent given but mode not chosen: "Choose where Luddy appears." → OB2 |

- Interactions: when setup finishes in the tab, the panel updates without a reload.
- Responsive behaviour: one column at every width; the button is full width below 400.
- Accessibility notes: h2 holds the state title; the change after setup is announced.

### OB1 — Before you start (disclosure and consent)
- Purpose: informed consent before any page content is read (FR-16).
- Layout: "Step 1 of 4", display title, intro, five numbered points in the margin-column layout, then the two actions **at the end of the content**. The actions are not fixed to the window, so they never cover the text. No accordion, no "read more" and no preticked box.
- Components used: `StepHeader`, Button, Alert.
- Content. Title: "Before you start". Intro: "Luddy helps you understand public LinkedIn posts and draft your own replies. Please read these five points first."

| # | Heading | Text on the screen |
|---|---|---|
| 1 (a) | What Luddy reads | "When you open Luddy on a post, it reads that post and the comments you can see. It does not read in the background, private messages or profiles. In side-panel-only mode it reads only text you select or paste." |
| 2 (b) | Where the text goes | "To the AI you choose, and nowhere else unless you add web search. A cloud AI receives the text on its servers under its own terms. A model on this computer keeps the text here. If you use web search, search queries go to the search service. Luddy has no server and sends nothing to its makers. On this device it keeps your settings, the install time and simple usage counts without any content. You can see and delete them." |
| 3 (c) | The risk to your LinkedIn account | "LinkedIn's rules do not allow extensions that copy its content or add things to its pages, even when you stay in control. LinkedIn looks for such extensions. It could restrict your features or your account. Luddy is not approved by or connected to LinkedIn." |
| 4 (d) | Other people's names | "Luddy removes author and commenter names from the page details before sending. Names written inside a post or comment may still be sent. Text you select or paste is sent as it is." |
| 5 (e) | You must be 18 or older | "Luddy is for adults only." |

  Actions: "I am 18 or older and I agree" (default, large) and "Not now" (outline, same size). Below: "You can read this again or withdraw at any time in Settings, Privacy and data." Link: "Privacy policy" (new tab).
- States:

| State | Content |
|---|---|
| Default | As above |
| Loading | After agreeing, the button keeps its label and shows progress until consent is stored |
| Empty | N/A as a data state, because the content is built in. Its counterpart is Declined: "Luddy is off. It has read nothing and will not. You can come back from the Luddy button in Chrome's toolbar, or remove Luddy from Chrome's extensions page." "Review again" |
| Error | "Your choice could not be saved, so Luddy is still off. Try again." |
| Partial | Returning after agreeing but before finishing setup: goes to the first unfinished step |

- Responsive behaviour: 320: title 32 px, margin column 24 px, buttons stacked at full width with agree first in reading order. 768: one column, 36rem, buttons side by side. 1024 and 1440: the same column, starting at grid column 3 rather than centred, with step text in the left margin.
- Accessibility notes: h1 title; each point is an h2 in an ordered list; both buttons at least 44 px high.

### OB2 — Where Luddy appears (mode choice)
- Purpose: choose in-page or side-panel-only mode with equal weight (FR-17).
- Layout: two bordered choices of the same size and style. **Neither is selected and neither is labelled recommended.** Both list what they do and what they cost. Side by side from 768, stacked below.
- Components used: RadioGroup `choice`, Button, Alert, `StepHeader`.
- Content. Title "Where should Luddy appear?"

| Choice | Text |
|---|---|
| In LinkedIn's page | "Drafts appear next to the comment box, and you can insert them. Research opens in the side panel. Chrome will ask for access to linkedin.com. Higher account risk: LinkedIn's rules prohibit adding elements to its pages." |
| Side panel only | "Luddy adds nothing to LinkedIn's page and has no standing access to it. You select or paste text, and copy drafts yourself. Lower account risk, but not none: copying content into an AI tool may still break the rules." |

  Primary: "Continue".
- States:

| State | Content |
|---|---|
| Default | Nothing selected. Continue is enabled; choosing it with no selection shows "Choose where Luddy should appear." |
| Loading | "Waiting for Chrome's permission prompt" |
| Empty | The default state is the empty state: no selection |
| Error | Access denied: "Chrome did not give Luddy access to linkedin.com, so in-page mode is off. Try again, or choose Side panel only." |
| Partial | Access given but not saved: "Saving did not finish. Continue to try again." |

- Interactions: the Chrome prompt appears only after Continue, with in-page mode selected.
- Responsive behaviour: 320: stacked. 768, 1024, 1440: two equal columns in the reading area.
- Accessibility notes: legend is the h1 question; descriptions belong to each radio.

### OB3 — Connect an AI
- Purpose: get from no provider to a tested connection with as little expertise as possible (FR-19 to FR-21; risk R8).
- Layout: (1) five provider choices, none selected, grouped "Cloud, uses your own account" and "On this computer or your own endpoint"; (2) fields for the chosen provider appear below; (3) test result; (4) continue.
- Components used: RadioGroup `choice`, Field, Input `secret`, Select, Button, Alert, `CommandBlock`, `DestinationLine`.
- Content. Title "Connect an AI". Help: "Luddy is free. A cloud AI charges you directly for what you use. A model on this computer is free to run but needs a capable machine. Not sure? If you already have an account with one of these, start there."

| Provider | Description | Fields |
|---|---|---|
| OpenAI | "Cloud. Can also search the web for evidence." | API key, model, key storage |
| Anthropic | "Cloud. Can also search the web for evidence." | API key, model, key storage |
| Google Gemini | "Cloud. Evidence needs a separate search key. Google requires paid services in the EEA, Switzerland and the UK; elsewhere, content on its unpaid service may be reviewed by people." | API key, model, key storage |
| OpenAI-compatible | "Any service that uses the same format. Requires HTTPS unless it runs on this computer." | Base URL, model, API key (optional), key storage |
| Ollama | "Runs on this computer. Text stays here unless you pick one of Ollama's cloud models." | Address (filled with the local default), model from the installed list |

  Gemini can be left out without changing the layout (PRD Q7). Under each key field: "Get a key from (provider)" (new tab) and where to find it. Key storage, a RadioGroup: "Keep on this device, encrypted" (preselected) / "Forget when Chrome closes". Note: "Encryption does not protect against malware or someone using your unlocked browser."
- States:

| State | Content |
|---|---|
| Default | No provider selected; no fields shown |
| Loading | "Testing the connection to (provider)" with "Cancel". States that the test sends a short fixed message and no LinkedIn content, and may cost a fraction of a cent on a paid account |
| Success | "Connected. (Model) replied." Destination line for drafts (§6.3), then "Continue" |
| Empty | Ollama has no models: "Ollama is running but has no models. Install one, then choose Check again." |
| Error, fields | "Enter your API key." / "Enter a full address that starts with https://." / "Plain HTTP works only for this computer. Use https:// instead." |
| Error, connection | E1–E13 |
| Error, Ollama unreachable | "Luddy cannot reach Ollama at (address). Start Ollama, or check the address, then choose Test again." |
| Error, Ollama blocked | "Ollama is running but refuses requests from Luddy. Allow Luddy's own address, then restart Ollama." `CommandBlock` with tabs for macOS, Windows and Linux containing `OLLAMA_ORIGINS=` and **this extension's exact origin**. "Do not allow all extensions: that would let any of them use your models." |
| Error, access refused | Custom endpoint: E13: "Chrome has not given Luddy access to (host)." "Allow access" asks again |
| Partial | "Skip for now" is available: "Luddy cannot draft or research until an AI is connected." |

- Interactions: a valid key is never shown again after saving. Changing provider keeps what was typed for the others in this visit. Model is a text field with a suggested value for cloud providers, so new models work.
- Responsive behaviour: 320: one column; command text wraps; buttons full width. 768: one column. 1024 and 1440: help for the chosen provider sits in the right-hand columns.
- Accessibility notes: showing the fields does not move focus; results are announced; errors are linked to fields.

### OB4 — Your voice (optional) and finish
- Purpose: offer the voice profile without blocking the first draft, then show how to start.
- Layout: the ST3 form with "Skip" and "Save and finish"; then a completion view.
- Components used: as ST3, plus `StepHeader`.
- States:

| State | Content |
|---|---|
| Default | "How should drafts sound? Everything here is optional." |
| Loading | "Saving" on the button |
| Empty | All fields blank is valid; "Save and finish" works |
| Error | "Your voice could not be saved. Your text is still here. Try again." |
| Partial | Skipped: "You can add your voice later in Settings." |
| Finished, in-page | "Luddy is ready." "1. Open LinkedIn. 2. Find the Luddy control on a post. 3. Choose Draft comments." If LinkedIn is already open: "Reload LinkedIn tabs that are already open." |
| Finished, side panel only | "1. Select a post's text on LinkedIn. 2. Right-click and choose Use selection in Luddy. 3. Copy the draft you like." |
| Finished, no AI | "One step left: connect an AI." |

- Responsive behaviour: as ST3.
- Accessibility notes: the completion h1 receives focus.

### ST1 — AI providers
- Purpose: add, test, switch and remove providers (FR-19, FR-20).
- Layout: page title, "In use now" with the destination lines for drafts and for research (§6.3), then a ledger of configured providers, then "Add a provider". The eye sees what is active first.
- Components used: `SettingsNav`, RadioGroup, Field, Input, Select, Badge, Button, Alert, AlertDialog, `CommandBlock`.
- States:

| State | Content |
|---|---|
| Default | Each row: provider, model, "Cloud" or "On this device", key "Saved, ends in 4F2A" or "Forgotten when Chrome closes". Actions "Use this", "Edit", "Remove" |
| Loading | Skeleton rows; "Testing" on the row being tested |
| Empty | "No AI connected. Luddy cannot draft or research yet." "Connect an AI" |
| Error | As OB3, shown inside the row |
| Partial | Session key gone: "Enter your key again. You chose not to store it." Ollama cloud model: "This model runs in Ollama's cloud. Text leaves this device." Endpoint access missing (E13): "Chrome has not given Luddy access to (host)." "Allow access" |

- Interactions: removal uses AlertDialog: "Remove OpenAI?" "Its key and model choice will be deleted from this device." "Remove OpenAI" / "Cancel". Removing the active provider then asks for another.
- Responsive behaviour: 320 and 768: navigation is a list above the content; row actions wrap under the row. 1024 and 1440: navigation in 3 columns, content in 7.
- Accessibility notes: h1 "AI providers"; the active row says "Active" in text.

### ST2 — Evidence search
- Purpose: choose how Research finds sources (FR-14, FR-15). The place where the Tavily key is added.
- Layout: "Search source in use", then options, then the key form.
- Components used: RadioGroup `choice`, Field, Input `secret`, Button, Alert, AlertDialog.
- States:

| State | Content |
|---|---|
| Default | Options: "Your AI provider's own search" (OpenAI and Anthropic only), "Tavily, with your own key", "No search: list claims only". Each says where queries go and that they may cost money, with a link to that service's pricing |
| Loading | "Testing Tavily" |
| Empty | "No search source. Research will list claims without checking them." |
| Error | Invalid key, quota, timeout or offline (E1, E3, E4, E5), naming Tavily |
| Partial | Active AI has no search of its own: that option is unavailable, with the reason "Only OpenAI and Anthropic include search in Luddy." |

- Interactions: changing the source shows the first-search notice again.
- Responsive behaviour: as ST1.
- Accessibility notes: an unavailable option can still be reached, with its reason in the description.

### ST3 — Your voice
- Purpose: make drafts sound like the user (FR-22).
- Layout: one column: Tone, Expertise, Draft language, Phrases to avoid, Writing samples.
- Components used: Field, Select, Input, Textarea, Button, Alert, AlertDialog.
- Content: every field is marked "(optional)".

| Field | Control and help |
|---|---|
| Tone | Select: No preference, Warm, Direct, Formal, Conversational |
| Expertise | Text: "What you know well, for example supply chain planning. Luddy will not claim experience you have not written here." |
| Draft language | Select: "Same as the post" (default), then languages |
| Phrases to avoid | Textarea, one per line |
| Writing samples | Up to 3 textareas; "Add a sample". "Use your own writing. Samples are sent to your AI with each draft request." |

- States:

| State | Content |
|---|---|
| Default | Saved values; "Save voice", "Clear voice" |
| Loading | Skeleton fields on open; "Saving" on the button |
| Empty | "No voice set. Drafts use the post's language and a neutral tone." Clear voice is not shown |
| Error | Too long: "This sample is too long. Shorten it to (limit) characters." Save failure keeps the text |
| Partial | "Saved" line lists what is set, for example "Tone and language set" |
| Unsaved changes | "You have unsaved changes" beside Save; leaving asks for confirmation |

- Responsive behaviour: 320 and 768: full width. 1024 and 1440: 36rem.
- Accessibility notes: "Remove sample 2" names its sample; focus moves to the next sample or the Add button.

### ST4 — Where Luddy appears
- Purpose: change mode later (FR-17).
- Layout and components used: as OB2, with the current mode selected and "Save choice".
- States:

| State | Content |
|---|---|
| Default | Current mode selected, followed by the access Luddy holds: "Access to linkedin.com: yes" or "none" |
| Loading | "Waiting for Chrome's permission prompt", or "Removing access" |
| Empty | No mode chosen yet: as OB2, nothing selected |
| Error | Denied: as OB2. Not removed: "Chrome still lists access to linkedin.com. Remove it in Chrome's extension settings." |
| Partial | Access removed in Chrome while in-page mode is on: "In-page mode is paused because Chrome no longer gives access." "Allow access" / "Use side panel only" |

- Interactions: switching to side panel only removes Luddy from open LinkedIn tabs and gives up the site permission. Drafts still in the page move to "Kept drafts".
- Responsive behaviour: as OB2 inside the settings layout.
- Accessibility notes: as OB2.

### ST5 — Privacy and data
- Purpose: see and delete everything Luddy stores, re-read the disclosure, withdraw consent and export the summary (FR-16, FR-25, FR-26).
- Layout: "Stored on this device" ledger → "Usage summary" → "What you agreed to" → "Delete everything" last, separated by a section space.
- Components used: `DataRow`, Button, AlertDialog, Alert.
- Data shown. Each row has a value, a reason and its own Delete:

| Item | Value shown | If deleted |
|---|---|---|
| AI keys | One row per provider: "Saved, ends in 4F2A" | That provider stops working |
| Search key | "Tavily: saved, ends in 91C0" | Research lists claims only |
| Provider and app settings | Active provider, model, endpoint, mode, search choice | Setup asks again |
| Voice profile | "Tone, language and 2 samples". "View" opens ST3 | Drafts use defaults |
| Consent | "Agreed on 23 December 2026" and whether the search notice was accepted | Luddy turns off at once |
| Usage counts | Totals by event. No content | Counts restart |
| Activation flag | "First drafts within 24 hours: yes / no / not recorded yet" | "Not recorded", and it stays so |
| **Install time** | Local date and time. "Used once to work out the line above. It is never exported." | If the flag is not recorded yet, it cannot be worked out |

  Posts, drafts and research: "Not stored. They are kept in memory and cleared when you close the browser."
- States:

| State | Content |
|---|---|
| Default | As above |
| Loading | Skeleton rows with their names visible; "Deleting" on one row |
| Empty | Per row: "Nothing stored", with no Delete. After deleting everything: OB1 with "Everything was deleted. Luddy is back to its first-run state." |
| Error | "The voice profile could not be deleted. Try again. If it fails again, removing Luddy from Chrome deletes its data." |
| Partial | Unreadable key: "This key is damaged and cannot be read. Delete it and add it again." |
| Usage summary (FR-26, Should) | "Preview summary" shows exactly what the file will contain, then "Save file". Empty: "No usage yet." Error: "The file was not saved. Try again." If FR-26 is cut, the counts stay on the screen |

- Interactions: single deletions confirm in AlertDialog: "Delete your voice profile?" / "Delete voice profile". Delete everything: "Delete everything Luddy stores?" lists the items; "Delete everything" / "Cancel"; focus starts on Cancel. Withdraw: "Withdraw consent?" "Luddy will stop reading at once. Your settings stay until you delete them." "Withdraw consent" / "Cancel".
- Responsive behaviour: 320: name, value, reason and Delete stack. 768 and up: name and value on the left, Delete on the right. 1024 and 1440: beside the settings navigation.
- Accessibility notes: each Delete names its item; after deletion focus moves to the next row's heading and the result is announced.

## 6. Interaction & feedback patterns
### 6.1 Rules
- **Forms and validation:** labels above; check on blur, then live once an error shows; move focus to the first invalid field on submit.
- **Feedback:** inline beside the action. No toasts. "Copied" stays for 4 s and does not hide anything when it goes.
- **Loading:** skeletons in the shape of the result plus text and Cancel. No spinners without text. Loading shows within 200 ms (NFR-2).
- **Destructive actions:** AlertDialog on extension pages. In-page and in the panel: inline confirmation, only when text would be lost or a gap is unfilled. The choice that keeps the user's text comes first.
- **Undo:** after Shorter or a tone change. Deletion has no undo and says so.
- **Optimistic updates:** none. Success is shown only after storage or the provider confirms.
- **Retries and cost:** one user action makes one request. Luddy never retries by itself. "Try again" is always a button.
- **Several places at once:** one open card per browser tab. Opening another folds the first and keeps its drafts.
- **External links:** new tab, `ExternalLink` icon and "opens in new tab" in the accessible name.

### 6.2 Request errors
Used by IP2, SP1, SP2, OB3, ST1 and ST2. "(Provider)" is replaced by the real name. Raw provider text is never shown as the message.

| ID | Cause | Message | Primary action |
|---|---|---|---|
| E1 | Invalid key | "(Provider) did not accept your key. It may be mistyped, expired or removed." | Check key |
| E2 | Unknown model | "(Provider) does not offer the model “(name)” to your account." | Choose a model |
| E3 | Quota or credit used up | "Your (provider) account has reached its limit or has no credit left. Check it on (provider)'s site." | Switch provider |
| E4 | Timeout | "(Provider) took too long to answer. Nothing was changed. Trying again may cost money." | Try again |
| E5 | Offline | "This computer is offline. Your text is still here." | Try again |
| E6 | Provider unavailable | "(Provider) is having problems. Try again later or switch provider." | Switch provider |
| E7 | Too many requests | "(Provider) asks you to slow down. Wait a moment, then try again." | Try again |
| E8 | Browser requests refused | "Your (provider) organisation does not allow requests from a browser. Ask its administrator, or use another provider." | Switch provider |
| E9 | Unusable answer | "The answer did not arrive in a usable form, so Luddy is not showing it." | Try again |
| E10 | Provider declined | "(Provider) declined to answer this request." | Edit text (panel) or Close (page) |
| E11 | Ollama unreachable | See OB3 | Test again |
| E12 | Ollama origin blocked | See OB3 | Show the fix |
| E13 | Endpoint access not granted | "Chrome has not given Luddy access to (host)." | Side panel and extension pages: "Allow access" opens Chrome's prompt. **In-page card: "Open settings"**, which opens ST1 at that provider with "Allow access". The page card cannot open the prompt itself (§9) |

### 6.3 Destination line
Shown in **every state of IP2, SP1 and SP2**, directly above the action that sends, and in OB3 and ST1 after a connection works (FR-20). It always names the **provider and the model** and says whether text leaves the device. It updates at once if the provider, model or search source changes. Text is 14 px, wraps, and is never truncated. "Change" opens ST1; for the search part it opens ST2.

Drafts never use web search, so their line has no search part. "(Model)" is the exact model name.

| # | Setup | Line for drafts (IP2, SP1) | Line for research (SP2) | Icon |
|---|---|---|---|---|
| DL1 | Cloud with its own search: OpenAI, Anthropic | "Sends to Anthropic, (model)." | "Sends to Anthropic, (model), including its web search." | `Cloud` |
| DL2 | Cloud plus Tavily: OpenAI, Anthropic, Google Gemini | "Sends to Google Gemini, (model)." | "Sends to Google Gemini, (model). Search queries go to Tavily." | `Cloud` |
| DL3 | Cloud, no search source | "Sends to OpenAI, (model)." | "Sends to OpenAI, (model). No web search: claims only." | `Cloud` |
| DL4 | Ollama on this computer, no search source | "Stays on this device: Ollama, (model)." | "Stays on this device: Ollama, (model). No web search: claims only." | `Laptop` |
| DL5 | Ollama on this computer plus Tavily | "Stays on this device: Ollama, (model)." | "Ollama, (model), runs on this device. Search queries leave it and go to Tavily." | `Laptop` and `Cloud` |
| DL6 | Custom endpoint elsewhere, no search source | "Sends to (host), (model)." | "Sends to (host), (model). No web search: claims only." | `Cloud` |
| DL7 | Custom endpoint elsewhere plus Tavily | "Sends to (host), (model)." | "Sends to (host), (model). Search queries go to Tavily." | `Cloud` |
| DL8 | Custom endpoint on this computer | "Stays on this device: (host and port), (model)." | As DL4 or DL5, with the host and port in place of Ollama | As DL4 or DL5 |
| DL9 | Ollama cloud model, no search source | "Leaves this device: sends to Ollama's cloud, (model)." | "Leaves this device: sends to Ollama's cloud, (model). No web search: claims only." | `Cloud` |
| DL10 | Ollama cloud model plus Tavily | As DL9 | "Leaves this device: sends to Ollama's cloud, (model). Search queries go to Tavily." | `Cloud` |
| DL11 | Ollama at an address elsewhere | "Sends to Ollama at (host), (model)." | The same, then the search part of DL6 or DL7 | `Cloud` |
| DL12 | Ollama on this computer, but Luddy cannot tell whether the model is a cloud model | "Sends to Ollama, (model). Luddy cannot confirm that it stays on this device." | The same, then the search part of DL6 or DL7 | `Cloud` |
| DL13 | No provider, or no model chosen | "No AI connected. Nothing can be sent." or "(Provider): no model chosen. Nothing can be sent." The sending action is replaced by "Connect an AI" or "Choose a model" | The same | `CircleDashed` |

If a search service fails during a request, the line stays as it was, because queries may already have been sent.

### 6.4 Note on selected or pasted text
Shown in **SP1 and SP2, in Empty and in Ready**, between the text and the destination line, whenever text can be or was selected or pasted. This includes "Use selection in Luddy", which opens Ready directly. It cannot be dismissed:

"Public posts and comments only. Do not select or paste private messages. Selected or pasted text is sent as it is, including any names."

It is left out only when Luddy read the text from a post itself (in-page mode, "Research this post") and the user has not changed it. Editing or pasting over that text brings it back.

## 7. Content guidelines
- **Voice:** plain, calm and exact. Say what Luddy did, what it did not do and what happens next. No exclamation marks, no flattery, no "magic", no urging to comment more.
- **Uncertainty:** say "the sources report", not "the truth is". Never call a person dishonest or a post fake.
- **LinkedIn:** name it only as fact. Never suggest approval, partnership or compliance. Never call either mode safe.
- **Capitals:** sentence case everywhere. Status labels start with a capital.
- **Buttons:** a verb and an object ("Draft comments", "Delete voice profile").
- **Numbers, dates:** locale-aware formatting. Dates in full ("12 March 2026"), never relative for sources. Numerals for counts.
- **Languages:** English interface, all strings in resource files with room for 30% growth. Drafts and quotes use `dir="auto"` and the post's language when it is known.

| Term | Meaning | Avoid |
|---|---|---|
| Draft | Text suggested by Luddy that the user can edit | Reply bot, auto-comment |
| Insert | Put a draft in LinkedIn's comment box | Post, send, publish |
| Claim | A statement that can be checked | Fact |
| Source | A page returned by the search | Reference, proof |
| Insufficient evidence | A search ran and did not settle the claim | Unknown, false |
| Not verified | No search ran | Insufficient evidence |
| On this device | Local address and not a known cloud model | Private, secure |
| Side panel | Chrome's panel beside the page | Sidebar, drawer |

## 8. Usability validation
No study with people has been run. Nothing below may be reported as user evidence.

| Method | Participants | Tasks | Result | Changes made |
|---|---|---|---|---|
| Throwaway static render of the draft card (320 and 560 px) and verdict list (320 px), light and dark, in headless Chromium | None; designer inspection | Look for overflow, hierarchy and colour confusion | No horizontal overflow. "Change tone" wrapped badly at 320. A fixed-height draft field hid text. Dark scrollbars were bright | Actions split into two set rows below 400; the field grows to 240 px; `color-scheme` set on every surface. Inter was not installed, so a fallback font was used |
| Moderated test of a built prototype | Planned: 5 people matching Maya or Daniel | Explain the disclosure in their own words; choose a mode; connect an AI; insert a draft; explain "Insufficient evidence" and "Not verified" | **Not run** | – |
| Setup test for non-technical users (R8) | Planned: in the beta | First drafts within 24 hours, against the 60% target | **Not run** | – |

Pass marks for the moderated test: 5 of 5 can state the account risk; 4 of 5 connect an AI without help; 0 of 5 read "Insufficient evidence" as "false".

## 9. Design assumptions, PRD conflicts and handover
### Assumptions for the project owner to confirm
| ID | Assumption |
|---|---|
| D1 | Research appears in the side panel in both modes (PRD A2) |
| D2 | Opening Luddy reads the post, and a second action sends it. This adds one click so that the destination is seen first |
| D3 | Consent is a single button that includes "18 or older", with "Not now" at equal size. No checkbox |
| D4 | The brand direction, mulberry colour and Luddy mark, as there were no brand assets |
| D5 | Extension pages follow the operating system's light or dark setting; there is no theme switch |
| D6 | Shortcut `Alt+Shift+L` and the right-click item "Use selection in Luddy" |
| D7 | The last four characters of a saved key are shown so that users can tell keys apart |
| D8 | Tone changes offered: Warmer, More direct, More formal, More casual |
| D9 | OB2 describes in-page mode as "higher" and side-panel-only as "lower" account risk. This is our reading of PRD §9, not a statement by LinkedIn |

### Conflicts and gaps in the PRD
The PRD was not edited. The design handles each one as shown.

| Item | Conflict or gap | What the design does |
|---|---|---|
| FR-25 | Its list leaves out the install time (gate finding 4), and also provider and app settings, mode and the search key | ST5 lists and deletes all of them |
| FR-11 | Does not name the surface (gate finding 3) | SP2, in both modes |
| FR-24 with FR-17 | Luddy must be inactive on messaging pages, but side-panel-only mode has no standing site access. The right-click route can still tell, because Chrome's click data includes the page address [C3]. Pasted text can never be tied to a page | "Use selection in Luddy" refuses text from messaging pages (SP1, SP2). For pasted text, the note in §6.4 is the only safeguard. The PRD should say what "inactive" means for pasted text |
| FR-16 (d) with FR-18 | "Names are removed from page details" is not true for selected or pasted text | OB1 point 4 and SP1 say that such text is sent as it is |
| FR-14, FR-19 | No requirement states that the Tavily key is entered, tested and removed | ST2 covers it |

### Handover to the architect
- In-page UI: closed shadow root by default. An extension-origin iframe is an acceptable alternative if the threat model prefers it; this design needs only that width, theme and focus behaviour stay the same.
- NFR-1: before activation, load only the trigger (no component library, no font). Load the card after activation.
- Chrome requires a user action to open the side panel, so "Research this post" must request it directly from the click.
- **Permission prompts.** Content scripts can use only a short list of extension APIs, and `chrome.permissions` is not on it [C1]. Permission requests must also come from a user action, such as a click on the page that asks [C2]. So every "Allow access" button sits on an extension page or in the side panel. From the in-page card, "Open settings" and "Open setup" send a message to the background script, which opens the page.
- **Messaging pages without site access.** Click data for a context menu item has an optional `pageUrl`, the address of the page where the item was clicked [C3]. With the `activeTab` permission, choosing a context menu item, the toolbar button or a shortcut also gives temporary access to the tab, including its address, until the user leaves the site or closes the tab [C4]. The documentation does not say whether `pageUrl` needs a permission, so test it in the oldest supported Chrome. If `pageUrl` is missing, keep the text note and load the selection.
- Verify: focus inside LinkedIn's own dialogs, which may trap focus; the font under LinkedIn's content security policy; the exact Ollama steps per operating system.
- Set the limits for text length, samples and phrases. This document shows them as "(limit)".

Chrome documentation, read 2026-12-23:

| ID | Page |
|---|---|
| C1 | Content scripts, "Understand content script capabilities": https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts |
| C2 | chrome.permissions, "Request optional permissions": https://developer.chrome.com/docs/extensions/reference/api/permissions |
| C3 | chrome.contextMenus, `OnClickData`: https://developer.chrome.com/docs/extensions/reference/api/contextMenus |
| C4 | The "activeTab" permission: https://developer.chrome.com/docs/extensions/develop/concepts/activeTab |
