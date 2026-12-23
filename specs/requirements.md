# Requirements — Luddy

Derived from `docs/product/prd.md` v0.2, `docs/design/ux-spec.md`, `docs/design/design-system.md` v0.1.1, `docs/design/accessibility.md` and `docs/architecture/*`. Every requirement has testable acceptance criteria. R-001 to R-028 correspond to FR-1 to FR-28. R-029 to R-035 cover behaviour that the approved documents need but no single FR states.

| Part of this document | Content |
|---|---|
| Traceability | PRD to requirement to task |
| Functional requirements | R-001 to R-035 with Gherkin |
| Resolutions | RS-01 to RS-28: conflicts and gaps settled here |
| Non-functional requirements | NR-001 to NR-016, and NR-101 to NR-129 for SR-1 to SR-29 |
| Checks not run by the automated suite | Who runs them |

**Open owner decisions.** R1, R6, Q7, Q8, C1 and S1 are open. Nothing in this document decides or accepts them. They block releases, not implementation with mocks and synthetic text.

## Traceability
| Req ID | PRD ref | Screen(s) | Priority | Test level (unit/integration/E2E) | Tasks |
|---|---|---|---|---|---|
| R-001 | FR-1 / J1, J2, J3 | IP1 | Must | unit + E2E | T-056, T-059, T-067 |
| R-002 | FR-2 / J1, J2, J3 | IP1, IP2 | Must | unit + E2E | T-056, T-057, T-059, T-062, T-067, T-068 |
| R-003 | FR-3 / J1, J2, J3 | IP2, SP2 | Must | unit + E2E | T-057, T-062 |
| R-004 | FR-4 / J1, J2 | IP2, SP1 | Must | unit + E2E | T-012, T-030, T-031, T-032, T-034, T-062 |
| R-005 | FR-5 / J1, J2 | IP2, SP1 | Must | unit + integration + E2E | T-030, T-044, T-053, T-063 |
| R-006 | FR-6 / J1, J2 | IP2, SP1 | Must | unit + E2E | T-044, T-062, T-076 |
| R-007 | FR-7 / J1, J2 | IP2 | Must | unit + E2E | T-058, T-063, T-067 |
| R-008 | FR-8 / J1, J2 | IP1, IP2 | Must | E2E + lint | T-002, T-014, T-054, T-055, T-058, T-067 |
| R-009 | FR-9 / J1, J2 | IP2, SP1 | Must | unit + E2E | T-032, T-034, T-058, T-063 |
| R-010 | FR-10 / J2 | IP2, SP1 | Must | unit + E2E | T-043, T-054, T-057, T-064, T-067 |
| R-011 | FR-11 / J3 | SP2 | Must | unit + integration + E2E | T-045, T-046, T-049, T-051, T-052, T-066 |
| R-012 | FR-12 / J3 | SP2 | Must | unit + E2E | T-045, T-049, T-052, T-054 |
| R-013 | FR-13 / J3 | SP2 | Must | unit + E2E | T-045, T-047, T-051 |
| R-014 | FR-14 / J3 | SP2, ST2 | Must | integration + E2E | T-008, T-047, T-048, T-049, T-050, T-052 |
| R-015 | FR-15 / J3 | SP2 | Must | unit + E2E | T-045, T-046, T-051, T-054, T-080 |
| R-016 | FR-16 / J4 | OB1, ST5 | Must | unit + E2E | T-016, T-025, T-026, T-034, T-060, T-072, T-083 |
| R-017 | FR-17 / J4 | OB2, ST4 | Must | unit + E2E | T-016, T-027, T-034, T-060, T-066, T-080 |
| R-018 | FR-18 / J1, J2, J3, J4 | SP1, SP2 | Must | unit + E2E | T-024, T-032, T-034, T-039, T-042, T-043, T-054 |
| R-019 | FR-19 / J4 | OB3, ST1 | Must | integration + E2E | T-011, T-016, T-017, T-022, T-028, T-035, T-036, T-037, T-038, T-040, T-041 |
| R-020 | FR-20 / J4 | IP2, SP1, SP2, OB3, ST1 | Must | unit + E2E | T-023, T-024, T-028, T-037, T-038, T-041, T-054, T-062, T-065 |
| R-021 | FR-21 / J4 | OB3, ST1 | Must | unit + integration | T-037, T-040 |
| R-022 | FR-22 / J5 | OB4, ST3 | Must | unit + E2E | T-011, T-017, T-069, T-070 |
| R-023 | FR-23 / J1, J2, J3 | IP2, SP1, SP2 | Must | unit + integration + E2E | T-009, T-021, T-022, T-031, T-032, T-044, T-046, T-049, T-052, T-054, T-062, T-065 |
| R-024 | FR-24 / J1, J2, J3 | IP1, SP1, SP2 | Must | unit + E2E | T-024, T-029, T-042, T-043, T-056, T-065, T-066, T-067, T-081 |
| R-025 | FR-25 / J4 | ST5 | Must | unit + E2E | T-012, T-016, T-026, T-041, T-071, T-072, T-073 |
| R-026 | FR-26 / J4 | ST5 | Should | unit + E2E | T-071, T-084 |
| R-027 | FR-27 / J3 | SP2, IP2, SP1 | Could | unit + E2E | T-008, T-085, T-086 |
| R-028 | FR-28 / J1, J2 | IP2, SP1 | Must | E2E + unit | T-061, T-062, T-063, T-064, T-065, T-066, T-067, T-076, T-077 |
| R-029 | FR-14, FR-19 / J3, J4 | ST2 | Must | unit + integration + E2E | T-048, T-050, T-054 |
| R-030 | FR-14, FR-15, FR-17, FR-19 / J3, J4 | OB2, OB3, SP2, ST1, ST2, ST4, ST5 | Must | E2E + integration | T-005, T-027, T-036, T-040, T-048, T-050, T-051, T-054, T-079, T-080 |
| R-031 | FR-3, FR-23 / J1, J2, J3 | IP2, SP1, SP2 | Must | unit + integration + E2E | T-022, T-024, T-037, T-039, T-040, T-042, T-043, T-052, T-065, T-070 |
| R-032 | FR-20, FR-17 / J1, J2, J4 | IP1, IP2, SP1, SP2 | Must | unit + E2E | T-019, T-060, T-065, T-066 |
| R-033 | FR-24, FR-28 / J1, J2, J3 | IP2, SP1, SP2 | Must | unit + E2E | T-018, T-029, T-031, T-043, T-066, T-073 |
| R-034 | FR-16, FR-17, FR-18 / J4 | SP3, OB1, OB4 | Must | unit + E2E | T-019, T-025, T-026, T-029, T-033, T-034, T-042 |
| R-035 | PRD §7, §9 (R1, R6, Q7) / J4 | N/A | Must | unit | T-079 |

| NR ID | Source | Tasks |
|---|---|---|
| NR-001 | NFR-1 | T-059, T-074 |
| NR-002 | NFR-2 | T-015, T-061, T-074, T-075 |
| NR-003 | NFR-3 | T-015, T-021, T-049, T-074, T-075 |
| NR-004 | NFR-4 | T-003, T-004, T-009, T-010, T-011, T-012, T-015, T-024, T-025, T-029, T-044, T-051, T-059, T-061, T-069, T-072, T-075, T-076, T-077, T-084, T-086 |
| NR-005 | NFR-5 | T-078, T-087 |
| NR-006 | NFR-6 | T-017, T-028, T-078, T-084 |
| NR-007 | NFR-7 | T-053 |
| NR-008 | NFR-8 | T-013, T-014, T-020, T-054 |
| NR-009 | NFR-9 | T-018, T-054, T-057, T-067, T-071, T-078 |
| NR-010 | NFR-10 | T-003, T-006, T-083 |
| NR-011 | NFR-11 | T-054, T-083 |
| NR-012 | NFR-12 | T-002, T-055, T-056, T-081 |
| NR-013 | NFR-13 | T-001, T-005, T-007, T-013, T-014, T-034, T-055, T-087 |
| NR-014 | NFR-14 | T-006, T-014, T-015, T-087 |
| NR-015 | NFR-15 | T-002, T-009, T-058, T-061 |
| NR-016 | PRD §6 | T-082 |
| NR-101 | SR-1 | T-019 |
| NR-102 | SR-2 | T-008, T-019, T-028, T-068, T-078 |
| NR-103 | SR-3 | T-008, T-019 |
| NR-104 | SR-4 | T-059, T-061, T-068 |
| NR-105 | SR-5 | T-002, T-055, T-058, T-067 |
| NR-106 | SR-6 | T-056, T-067 |
| NR-107 | SR-7 | T-016, T-019, T-026, T-042, T-049, T-060 |
| NR-108 | SR-8 | T-006, T-068 |
| NR-109 | SR-9 | T-020, T-023 |
| NR-110 | SR-10 | T-022, T-030, T-031, T-035, T-047, T-048, T-070 |
| NR-111 | SR-11 | T-030, T-053 |
| NR-112 | SR-12 | T-045, T-053 |
| NR-113 | SR-13 | T-045 |
| NR-114 | SR-14 | T-054 |
| NR-115 | SR-15 | T-002, T-006, T-078 |
| NR-116 | SR-16 | T-017, T-020, T-038 |
| NR-117 | SR-17 | T-017, T-069, T-073, T-078 |
| NR-118 | SR-18 | T-072, T-073 |
| NR-119 | SR-19 | T-018, T-071, T-078, T-084 |
| NR-120 | SR-20 | T-022, T-036 |
| NR-121 | SR-21 | T-020, T-021, T-022, T-035, T-036 |
| NR-122 | SR-22 | T-006 |
| NR-123 | SR-23 | T-001, T-007, T-087 |
| NR-124 | SR-24 | T-079 |
| NR-125 | SR-25 | T-057, T-067 |
| NR-126 | SR-26 | T-002, T-016, T-060, T-068 |
| NR-127 | SR-27 | T-023, T-037, T-038 |
| NR-128 | SR-28 | T-037, T-039 |
| NR-129 | SR-29 | T-085 |

## Functional requirements

Conventions used in every requirement:
- "Screen" IDs (IP, SP, OB, ST), error codes and destination lines (DL1 to DL13) are defined in `docs/design/ux-spec.md` §4 to §6. Exact copy comes from there unless §"Resolutions" below changes it.
- "The mock" is the loopback server in `tests/mock-provider`. "Fixture page" is a synthetic page served as `www.linkedin.com` by the test harness. No scenario needs a real site, account or key.
- "Nothing is sent" means that the mock's request log is unchanged.
- Scenario IDs (AC-…) are quoted by the tasks and by test names.

### R-001 — One branded control per supported post or comment box
**Description:** In in-page mode the system shall show one Luddy trigger (IP1) on each supported post or open comment box, without covering or moving anything on the page.

**Acceptance criteria**
```gherkin
Scenario: AC-001a one control per target
  Given consent exists, in-page mode is on and the fixture feed is open
  When posts come near the screen
  Then each supported post has exactly one trigger with the Luddy mark and the word "Luddy"
  And a post whose comment box is open shows its trigger at the box and not a second one on the post
  And a reply box has its own trigger named "Luddy: open for this reply"

Scenario: AC-001b nothing is covered or shifted
  Given the fixture feed with a post marked as an advertisement and all LinkedIn-like controls measured
  When triggers are added
  Then no trigger overlaps a page control or the advertisement and layout shift stays below 0.01

Scenario: AC-001c no safe place
  Given a post without 28 px of free space, or a post with fewer than two agreeing signals
  When the page is scanned
  Then that post gets no trigger and the page is otherwise unchanged
```
**UI states:** default · loading (none on the trigger) · empty · error (no trigger) · partial ("Luddy, drafts kept") · no AI connected
**Notes:** Below 96 px of free space the trigger is the 28×28 mark. It uses no LinkedIn branding. Shown never before consent, in side-panel-only mode or on messaging pages.

### R-002 — Read only after activation
**Description:** The system shall extract post text only after the user activates Luddy for that post. Before that it may inspect structure only.

**Acceptance criteria**
```gherkin
Scenario: AC-002a scrolling reads nothing
  Given the fixture feed whose text getters record every read
  When the feed loads and is scrolled to the end
  Then no text content was read and nothing is sent

Scenario: AC-002b activation reads one post only
  Given two posts on the fixture feed
  When the user activates the trigger on the first post
  Then only the first post and its loaded comments are read, and still nothing is sent

Scenario: AC-002c a scripted click does nothing
  Given the production build
  When a page script dispatches a synthetic click on the trigger's host element
  Then nothing is read, no card opens and nothing is sent
```
**UI states:** IP1 default · IP2 "Reading visible text" after 200 ms · empty · error
**Notes:** Opening the card reads the post; a second, labelled action sends it (design assumption D2).

### R-003 — Visible text only, and say when it is partial
**Description:** The system shall use only text already displayed. It shall not expand threads, scroll or call LinkedIn endpoints, and shall say when context is partial.

**Acceptance criteria**
```gherkin
Scenario: AC-003a shortened post
  Given a fixture post shortened by "see more"
  When the user opens Luddy on it
  Then the post stays shortened and the notice "Using visible text only…" appears before anything is sent

Scenario: AC-003b read again
  Given the shortened post is open in the card
  When the user expands it with the page's own link and chooses "Read again"
  Then the full text is used and the notice disappears

Scenario: AC-003c unsupported media
  Given a fixture post with an image and text
  When the user opens Luddy on it
  Then the card says that Luddy reads text only and has not seen the image
```
**UI states:** default · loading · empty ("This post has no text that Luddy can read.") · error · partial
**Notes:** Tests fail if the page receives a scroll call or any request from Luddy.

### R-004 — Three distinct drafts with stated angles
**Description:** The system shall return exactly three drafts per request: Add insight, Ask a question, Offer a counterpoint.

**Acceptance criteria**
```gherkin
Scenario: AC-004a valid answer
  Given a connected mock provider and text for a post
  When the user chooses "Draft comments"
  Then three rows appear with the three angle labels, the first one open, each at most 1,250 characters

Scenario: AC-004b malformed answer
  Given the mock returns broken JSON, two drafts, an empty draft, two identical drafts or an answer that was cut off
  When the request finishes
  Then the screen shows E9 with "Try again", never the raw output, and exactly one request was made
```
**UI states:** default · loading (three skeleton rows with the real labels, Cancel) · empty · error · partial (shortened text)
**Notes:** Output is validated with Zod before display. No repair call is made. Partial streamed text is never shown.

### R-005 — Grounded drafts with visible gaps
**Description:** Drafts shall refer to the post and shall not invent experience, credentials or statistics for the user. A needed personal detail is a visible gap to fill.

**Acceptance criteria**
```gherkin
Scenario: AC-005a the request carries the rules
  Given any draft request to the mock
  When the request body is inspected
  Then it contains the post text as labelled data, the rules against invented experience, credentials and statistics, and no tools

Scenario: AC-005b a gap blocks until confirmed
  Given a draft containing "[your own example]"
  When the user chooses Insert or Copy
  Then the screen says "This draft still has a gap." with "Fill it in" first and "Insert anyway" or "Copy anyway" second
  And nothing is inserted or copied until the user chooses

Scenario: AC-005c go to the gap
  Given the same draft
  When the user chooses "Go to it"
  Then focus is in the draft field with the gap selected

Scenario: AC-005d a link the user did not choose
  Given a draft whose text contains a web address
  When it is shown
  Then the address has been replaced by a visible gap
```
**UI states:** default · gap shown · gap confirm · resolved · error
**Notes:** A gap is any text of 2 to 80 characters in square brackets (resolution RS-19). Real draft quality is a separate manual evaluation (NR-016).

### R-006 — Edit, regenerate, shorten, change tone
**Description:** The user shall be able to edit a draft, ask for new drafts, make a draft shorter or change its tone, by keyboard, without losing edits silently.

**Acceptance criteria**
```gherkin
Scenario: AC-006a shorten and undo
  Given three drafts
  When the user chooses "Shorter" on one of them
  Then only that row is busy, the result says "Shortened" with "Undo", and Undo restores the previous text

Scenario: AC-006b change tone
  Given an open draft
  When the user opens "Change tone", picks "Warmer" with the arrow keys and chooses "Apply"
  Then one request is made after Apply and only that draft changes

Scenario: AC-006c edits are protected
  Given the user has edited a draft
  When the user chooses "New drafts"
  Then "New drafts will replace your edits." appears with "Keep editing" first, and nothing is sent until "Replace edits" is chosen

Scenario: AC-006d adjusting fails
  Given an edited draft and a mock that returns E7
  When the user chooses "Shorter"
  Then the edited text is unchanged and E7 is shown under that row
```
**UI states:** default · adjusting · edited · confirm replace · error · cancelled
**Notes:** Tones: Warmer, More direct, More formal, More casual. An adjusted draft uses the edited text, not the original.

### R-007 — Insert only on request, never overwrite silently
**Description:** The system shall place a draft in the comment box only when the user chooses Insert, and shall ask when the box already has text.

**Acceptance criteria**
```gherkin
Scenario: AC-007a insert into an empty box
  Given an open, empty fixture comment box and a draft
  When the user chooses "Insert"
  Then the text is in the box, can be edited and undone, the card folds to "Inserted. Check it, then post it with LinkedIn's button." and focus is in the box

Scenario: AC-007b the box has text
  Given the comment box contains "My own words"
  When the user chooses "Insert"
  Then "Add after it", "Replace it" and "Cancel" are offered in that order and the box is unchanged until one is chosen

Scenario: AC-007c cancel
  Given that question is open
  When the user presses Esc
  Then the box and the draft are unchanged and focus returns to "Insert"
```
**UI states:** default · confirm · inserted · insert failed
**Notes:** After insertion the box's text is compared with the draft. A difference is treated as a failure (R-009).

### R-008 — Never operate LinkedIn's controls
**Description:** The system shall never activate a LinkedIn submit, send, react, connect, follow or navigation control.

**Acceptance criteria**
```gherkin
Scenario: AC-008a spies stay at zero
  Given every control on every fixture page has a spy for click, submit, pointer and key events
  When all J1 to J5 end-to-end tests run in both modes
  Then every spy records 0 activations caused by Luddy

Scenario: AC-008b a draft with a line break or Enter
  Given a draft with several lines
  When it is inserted
  Then the comment is not submitted and the fixture's submit spy records 0

Scenario: AC-008c lint blocks the code path
  Given a source file in the in-page folder that calls click(), submit(), requestSubmit() or dispatchEvent on a host element
  When the linter runs
  Then it fails
```
**UI states:** N/A — a restriction, not a screen
**Notes:** The spy assertion is a shared fixture that runs after every end-to-end test.

### R-009 — Copy is always there
**Description:** The system shall always offer Copy and fall back to it when insertion fails.

**Acceptance criteria**
```gherkin
Scenario: AC-009a copy
  Given a draft in the card or the side panel
  When the user chooses "Copy"
  Then the clipboard holds the draft exactly and "Copied" is shown and announced for 4 seconds

Scenario: AC-009b insertion fails
  Given a comment box the adapter does not recognise, or one that changes the text
  When the user chooses "Insert"
  Then the draft is kept, "Luddy could not reach the comment box…" is shown and Copy becomes the primary button

Scenario: AC-009c the clipboard is refused
  Given clipboard access fails
  When the user chooses "Copy"
  Then the text is selected in the field with "Copying did not work. The text is selected: press Ctrl+C or Command+C."
```
**UI states:** default · copied · insert failed · copy failed
**Notes:** Right-to-left text, emoji and line breaks must survive copying.

### R-010 — Reply to the right comment
**Description:** For replies the system shall identify the target comment, include the parent post and visible thread, and show which comment is being answered.

**Acceptance criteria**
```gherkin
Scenario: AC-010a nested thread
  Given a fixture thread with three levels and an open reply box under the second comment
  When the user activates the trigger beside the box
  Then the card shows "Replying to" with an excerpt of the second comment and the request contains it as the target

Scenario: AC-010b uncertain target
  Given a reply box whose target cannot be determined
  When the card opens
  Then it asks the user to select the comment and choose "Use selection", and drafting is not available until then

Scenario: AC-010c nothing selected
  Given that question is shown and no text is selected
  When the user chooses "Use selection"
  Then "No text is selected. Select the comment first." is shown

Scenario: AC-010d side panel
  Given side-panel-only mode with "A reply" chosen and the comment field empty
  When the user chooses "Draft replies"
  Then "Add the comment you are replying to." is shown at the field and nothing is sent
```
**UI states:** default · target needed · partial ("The original post is not visible, so drafts use this thread only") · error
**Notes:** "Change" returns to the selection step.

### R-011 — Summary, claims and opinions for one post
**Description:** On request the system shall show, in the side panel (SP2) in both modes, a neutral summary of 2 to 4 sentences, up to 5 checkable claims, and opinions listed separately.

**Acceptance criteria**
```gherkin
Scenario: AC-011a mixed post
  Given a post with facts and opinions and a mock that returns both
  When the user chooses "Research this text"
  Then the summary appears first, then at most 5 claims, and the opinions under "Opinions, not checked"

Scenario: AC-011b nothing to check
  Given the mock returns no claims
  When the job finishes
  Then "No checkable claims in this text." is shown with the summary and opinions, and no search was made

Scenario: AC-011c unusable analysis
  Given the first call returns text that fails validation
  When the job finishes
  Then E9 is shown, no claim is shown and no search was made
```
**UI states:** empty · ready · loading (steps as text) · results · nothing to check · error · cancelled · partial
**Notes:** No overall score or verdict on the post or its author is ever shown.

### R-012 — Four statuses, backed by retrieved sources
**Description:** With a search source each checked claim shall have one status: Supported, Disputed, Mixed evidence or Insufficient evidence. The first three need at least one source returned by the search for that claim.

**Acceptance criteria**
```gherkin
Scenario Outline: AC-012a verdict with a registered source
  Given the comparison returns <status> with a source ID from the registry
  When the claim is shown
  Then it has the label <label>, its icon, a reason and that source
  Examples:
    | status    | label          |
    | supported | Supported      |
    | disputed  | Disputed       |
    | mixed     | Mixed evidence |

Scenario: AC-012b no usable source
  Given the comparison returns "supported" with no source or only unknown source IDs
  When the claim is shown
  Then its status is "Insufficient evidence"

Scenario: AC-012c invented address
  Given the model's reason or source list contains an address that the search did not return
  When the claim is shown
  Then that address appears nowhere on the screen
```
**UI states:** checking · supported · disputed · mixed · insufficient · failed
**Notes:** The rule is a pure function with 100% branch coverage. All statuses have the same visual weight.

### R-013 — Sources beside the claim
**Description:** Each source shall show title, domain, link and, when available, date. Links open in a new tab on a user click. Results say that AI can be wrong.

**Acceptance criteria**
```gherkin
Scenario: AC-013a source list
  Given a claim with two sources, one without a date
  When it is shown
  Then both appear without any extra click, with title, domain and either the full date or "date not shown"
  And "AI can be wrong. Open the sources before you rely on this." is above the claims

Scenario: AC-013b opening a source
  Given a shown source
  When the user activates its link
  Then it opens in a new tab with no referrer and no opener

Scenario: AC-013c unsafe address
  Given the search returns a javascript:, data: or file: address
  When the registry is built
  Then that source is left out
```
**UI states:** with date · date not shown · none
**Notes:** No previews, icons or images are loaded from the network. OpenAI requires sources to be prominent and clickable.

### R-014 — Search by the provider or by a search service, after a notice
**Description:** Evidence shall come from native search (OpenAI, Anthropic) or from a search service with the user's own key. Before the first search the system shall disclose that queries leave the device and may cost money.

**Acceptance criteria**
```gherkin
Scenario: AC-014a first search notice
  Given a search source is set and its notice has not been accepted
  When the user chooses "Research this text"
  Then the notice names the search service, says that queries leave the device, may contain details from the post and may cost money, and nothing is sent yet

Scenario: AC-014b list claims only
  Given the notice is shown
  When the user chooses "List claims only"
  Then one model call and no search is made, and the claims are "Not verified"

Scenario: AC-014c local model with a search service
  Given Ollama with a local model and Tavily in a build that includes Tavily
  When the notice and the destination line are shown
  Then both say that search queries go to Tavily

Scenario: AC-014d search fails
  Given the search answers with E3 while the model works
  When research runs
  Then "Search is unavailable. Showing claims only." is shown with claims marked "Not verified" and no second search is tried

Scenario: AC-014f a claim was not reached
  Given research stopped at its time limit after 3 of 5 claims
  When the results are shown
  Then the 3 finished claims stay, the others say "Not checked. The search stopped before this claim." with "Check this claim"
  And choosing it starts one job for that claim only and the other results do not change

Scenario: AC-014e the notice is enforced in the worker
  Given the notice was not accepted
  When a research job in search mode reaches the worker
  Then the worker refuses it with reason notice_needed and nothing is sent
```
**UI states:** notice · loading · results · search failed · partial
**Notes:** The notice also states the number of calls and the service's own data notice (RS-17, RS-18). It is recorded per search service and shown again when the service changes. **Whether a release contains a search service is open decision S1; see R-030.**

### R-015 — No verdict without a search source
**Description:** Without a search source the system shall give no verdicts. It shall list claims as "Not verified" with suggested queries.

**Acceptance criteria**
```gherkin
Scenario: AC-015a claims only
  Given Ollama without a search source
  When the user researches a post
  Then each claim is "Not verified" with a suggested query and "Copy query", and the info notice "Claims only…" is above the list

Scenario: AC-015b the model tries to give a verdict
  Given the mock adds "status": "supported" and a source to a claim
  When the answer is processed in claims-only mode
  Then no verdict word and no source is shown

Scenario: AC-015c next step
  Given the claims-only state
  When the build contains a search service or the active provider has its own search
  Then the action is "Add a search source", which opens ST2
  And otherwise it is "Switch provider", which opens ST1
```
**UI states:** claims only · nothing to check · error
**Notes:** The claims-only result type has no verdict field, so a verdict cannot be represented.

### R-016 — Disclosure and consent before any reading
**Description:** Before reading any content the system shall show five plain-language points on OB1 and require an explicit action to agree.

**Acceptance criteria**
```gherkin
Scenario: AC-016a all five points
  Given a fresh install
  When OB1 opens
  Then points (a) to (e) are fully visible without expanding anything, with "I am 18 or older and I agree" and "Not now" at equal size and nothing preselected

Scenario: AC-016b decline
  Given OB1 is open
  When the user chooses "Not now"
  Then Luddy stays off, no trigger appears, the side panel says "Luddy is off." and draft and research requests are refused in the worker

Scenario: AC-016c storing fails
  Given the consent record cannot be written
  When the user agrees
  Then "Your choice could not be saved, so Luddy is still off. Try again." is shown and Luddy stays off

Scenario: AC-016d read again and withdraw
  Given consent exists
  When the user opens Privacy and data, reads the disclosure again and withdraws consent
  Then running jobs are cancelled, triggers and cards disappear and reading is off at once
```
**UI states:** default · saving · declined · error · returning (first unfinished step)
**Notes:** A changed disclosure has a new version and asks again. The record holds version and time.

### R-017 — Choose where Luddy appears
**Description:** The user shall choose in-page or side-panel-only mode, with neither preselected, and may change it later. LinkedIn access is requested only for in-page mode.

**Acceptance criteria**
```gherkin
Scenario: AC-017a no default
  Given consent exists and no mode is set
  When OB2 opens and the user chooses "Continue"
  Then "Choose where Luddy should appear." is shown and no mode is stored

Scenario: AC-017b side panel only
  Given the user chooses "Side panel only"
  When a fixture LinkedIn page is open
  Then the page's DOM is unchanged, no script is registered and Luddy holds no LinkedIn site permission

Scenario: AC-017c access denied
  Given in-page mode is selected and Chrome's permission request is refused
  When the answer arrives
  Then in-page mode stays off and the screen explains both ways forward

Scenario: AC-017d change later
  Given in-page mode with an open card and drafts
  When the user saves "Side panel only" on ST4
  Then triggers and cards leave open tabs, drafts move to "Kept drafts", the script is unregistered and the site permission is given up
```
**UI states:** default · waiting for permission · none selected · denied · partial (access removed in Chrome: "In-page mode is paused…")
**Notes:** The permission request is called directly in the click handler. Chrome's own prompt is checked by hand (see "Checks not run by the automated suite"). For a build without in-page mode see RS-21.

### R-018 — Everything works in side-panel-only mode
**Description:** In side-panel-only mode the user shall supply text by selecting and right-clicking or by pasting, and use every J1 to J3 feature with Copy in place of Insert.

**Acceptance criteria**
```gherkin
Scenario: AC-018a selection
  Given text is selected on a fixture post
  When "Use selection in Luddy" is chosen
  Then the side panel opens with the text filled in, the text note is visible and nothing is sent

Scenario: AC-018b full flow without DOM change
  Given side-panel-only mode
  When J1, J2 and J3 are completed
  Then each ends with a copied draft or shown results, "Insert" is never offered and the page's DOM snapshot is identical

Scenario: AC-018c missing text
  Given the text field is empty
  When the user chooses "Draft comments"
  Then "Add the post text first." is shown at the field and nothing is sent

Scenario: AC-018d long selection
  Given 30,000 selected characters
  When they are loaded
  Then all are kept in the field and the partial notice says that only the first part will be sent
```
**UI states:** SP1 and SP2: empty · ready · loading · drafts or results · partial · error · kept drafts · messaging page · page not recognised
**Notes:** Field limit 50,000 characters. The first 12,000 are sent at most.

### R-019 — Five provider types, tested and selectable
**Description:** The user shall configure OpenAI, Anthropic, Google Gemini, an OpenAI-compatible endpoint and Ollama, test each connection, and select the active provider and model.

**Acceptance criteria**
```gherkin
Scenario: AC-019a shared contract suite
  Given the mock in each of the five formats
  When the contract suite runs
  Then every adapter passes the same cases for success, structured output, refusal, errors, slow start, broken stream, oversized answer and cancel

Scenario Outline: AC-019b distinct errors
  Given a mock that answers with <case>
  When the user tests the connection
  Then <code> is shown with its own message and next step, and no provider text is shown
  Examples:
    | case           | code |
    | invalid key    | E1   |
    | unknown model  | E2   |
    | used-up quota  | E3   |
    | no answer      | E4   |
    | offline        | E5   |

Scenario: AC-019c endpoint rules
  Given the OpenAI-compatible form
  When the user enters http://example.com, https://user@host, an address on linkedin.com or an address with a fragment
  Then the field explains the rule and nothing is sent

Scenario: AC-019d switch provider
  Given two tested providers
  When the user chooses "Use this" on the second
  Then it becomes active, every open screen shows the new destination and the next request goes only there
```
**UI states:** OB3 and ST1: default · testing · connected · empty · field error · connection error · partial (session key gone, access missing)
**Notes:** No provider is preselected. Suggested models are editable text. The key is never shown again; the last four characters are. Changing an endpoint's origin asks for the key again. Gemini is built and tested with mocks; see R-030 for releases.

### R-020 — Always show the destination
**Description:** The system shall always show the active provider and model and whether text leaves the device, before the action that sends.

**Acceptance criteria**
```gherkin
Scenario Outline: AC-020a all setups
  Given the setup of destination line <line>
  When IP2, SP1, SP2, OB3 or ST1 is shown
  Then the text and icon match ux-spec §6.3, as changed by RS-01 and RS-05
  Examples:
    | line |
    | DL1 to DL7 |
    | DL9 to DL13 |

Scenario: AC-020b on this device
  Given Ollama on loopback with a model that Ollama lists without remote_host, remote_model or a cloud tag
  When the line is shown
  Then it says "Stays on this device: Ollama, (model)."

Scenario: AC-020c cloud or unknown model
  Given Ollama with a cloud model, or a model missing from its list
  When the line is shown
  Then it uses DL9 or DL12 and never says "Stays on this device"

Scenario: AC-020d the destination changed before sending
  Given a card that shows OpenAI
  When the active provider was changed elsewhere and the user chooses "Draft comments" before the card has updated
  Then the worker refuses with destination_changed, nothing is sent and the card shows the new destination
```
**UI states:** known · cannot confirm · not set up · updated
**Notes:** 14 px, wraps, never truncated. Icons are decorative; the words carry the meaning. Position: RS-07.

### R-021 — Exact help for Ollama
**Description:** Setup shall tell an unreachable Ollama server from a blocked origin and show the exact fix for Luddy's own origin.

**Acceptance criteria**
```gherkin
Scenario: AC-021a unreachable
  Given nothing listens at the Ollama address
  When the user tests the connection
  Then E11 is shown: start Ollama or check the address

Scenario: AC-021b origin blocked
  Given GET /api/tags answers and POST /api/chat returns 403 for a local model
  When the user tests the connection
  Then E12 is shown with steps for macOS, Windows and Linux containing OLLAMA_ORIGINS=chrome-extension:// followed by this extension's ID
  And the text warns against allowing all extensions and contains no wildcard

Scenario: AC-021c no models
  Given Ollama lists no models
  When the user opens the Ollama form
  Then "Ollama is running but has no models. Install one, then choose Check again." is shown
```
**UI states:** default · testing · connected · empty · unreachable · blocked
**Notes:** An existing value is extended with a comma. Steps follow architecture §7.3.

### R-022 — Your voice
**Description:** The user shall be able to set tone, expertise, draft language, phrases to avoid and up to 3 writing samples. All fields are optional.

**Acceptance criteria**
```gherkin
Scenario: AC-022a used in the next request
  Given all voice fields are saved
  When a draft is requested
  Then the mock's request contains them, and a research request contains none of them

Scenario: AC-022b language
  Given a German post
  When no language is set
  Then the request asks for the post's language
  And when "French" is set it asks for French

Scenario: AC-022c too long
  Given a sample of 2,001 characters
  When the user saves
  Then "This sample is too long. Shorten it to 2,000 characters." is shown at the field and nothing is lost

Scenario: AC-022d clear
  Given a saved voice
  When the user confirms "Clear voice"
  Then the record is deleted and the next request carries no voice
```
**UI states:** ST3 and OB4: default · loading · empty · error · partial (what is set) · unsaved changes
**Notes:** Limits: expertise 500; 20 phrases of 80; 3 samples of 2,000 characters. Stored encrypted. Language list: RS-20.

### R-023 — Honest request states, cancel, no automatic retry
**Description:** Every request shall have loading, empty, partial, error and cancelled states, can be cancelled, and is never repeated automatically.

**Acceptance criteria**
```gherkin
Scenario: AC-023a cancel
  Given a running draft request
  When the user chooses "Cancel"
  Then the mock sees the connection close, the screen says "Cancelled. The provider may still charge for work already done." and the text is kept

Scenario Outline: AC-023b one failure, one request
  Given the mock answers with <code>
  When the user sends one request
  Then the message and primary action for <code> are shown and the log holds exactly one request until the user acts
  Examples:
    | code |
    | E1 to E10 |
    | E14 |

Scenario: AC-023c time limit
  Given a mock that never answers and a shortened test limit
  When the limit is reached
  Then the request is aborted and E4 is shown

Scenario: AC-023d the worker stops
  Given a running job
  When the service worker is terminated
  Then the screen shows E9 with "Try again" and the source text and earlier drafts are still there
```
**UI states:** loading · empty · partial · error · cancelled
**Notes:** Limits: 60 s cloud, 120 s loopback, 120 s per research call, 240 s per research job. The loading state appears within 200 ms. After 10 s: "Still working. Local models can take longer."

### R-024 — Unknown and messaging pages
**Description:** If a page is not recognised the system shall leave LinkedIn unaffected and offer the side panel. It shall be inactive on messaging pages.

**Acceptance criteria**
```gherkin
Scenario: AC-024a changed markup
  Given a fixture page whose posts no longer match two signals
  When it loads in in-page mode
  Then no trigger appears, the page has no error and the side panel says "Luddy does not recognise this page…" and accepts text

Scenario: AC-024b messaging page
  Given in-page mode and a fixture page at /messaging, /sales/inbox or /talent/inbox
  When it loads, or the user navigates to it without a page load
  Then no trigger appears, nothing is read, and sending in the side panel is disabled with "Luddy is off on LinkedIn messages."

Scenario: AC-024c selection from a messaging page
  Given either mode and click data whose pageUrl is a messaging page
  When "Use selection in Luddy" is chosen
  Then the text is discarded, neither stored nor sent, and the panel says "Luddy is off on LinkedIn messages. The selected text was not used."

Scenario: AC-024d message window on the feed
  Given the fixture feed with a floating message window
  When in-page mode scans the page
  Then the window gets no trigger and its text is never read
```
**UI states:** page not recognised · messaging page
**Notes:** AC-024b applies in in-page mode only. In side-panel-only mode Luddy has no site access and cannot know the page's address; there AC-024c covers selections (architecture §11). Pasted text cannot be tied to a page. The text note (ux-spec §6.4) is the safeguard. If `pageUrl` is missing, the text is loaded with the note.

### R-025 — See and delete everything stored
**Description:** The user shall be able to view and delete every stored item on ST5, one by one or all at once: keys, search key, provider and app settings, voice, consent, usage counts, activation flag, install time.

**Acceptance criteria**
```gherkin
Scenario: AC-025a delete one item
  Given every item is stored
  When the user confirms deletion of the voice profile
  Then only that record is gone, the row says "Nothing stored" and the result is announced

Scenario: AC-025b delete everything
  Given every item is stored, a job runs and in-page mode is on
  When the user confirms "Delete everything"
  Then the job stops, page elements disappear, the database and session storage are empty, all optional site access is given up and OB1 opens in first-run state

Scenario: AC-025c deletion fails
  Given the store refuses the deletion
  When the user confirms
  Then "The voice profile could not be deleted…" is shown and the row still shows the item

Scenario: AC-025e counts, flag and install time are recorded
  Given a fresh install at a known time and a connected mock provider
  When the user gets a first set within 24 hours, inserts one draft and then copies another draft of the same set
  Then ST5 shows the install time, the flag "yes", one set shown and one use, counted as inserted
  And an update of the extension changes none of them

Scenario: AC-025d damaged key
  Given a key record that cannot be decrypted
  When ST5 or ST1 opens
  Then "This key is damaged and cannot be read. Delete it and add it again." is shown and nothing is sent with it
```
**UI states:** default · loading · empty per row · deleting · error · partial (damaged key)
**Notes:** Effects of each row: architecture §6 "View and delete". Confirmation dialogs start on Cancel. The search key row is absent in a build without a search service.

### R-026 — Preview and save a usage summary (Should)
**Description:** The user may see, then save, a content-free summary of local usage.

**Acceptance criteria**
```gherkin
Scenario: AC-026a preview equals file
  Given usage counts and an activation flag
  When the user chooses "Preview summary" and then "Save file"
  Then the file's content is identical to the preview and holds dates, event names, provider types, outcomes, counts and the flag only

Scenario: AC-026b no content leaks
  Given marker strings in posts, drafts, names, addresses and keys
  When the file is saved
  Then it contains none of them, and neither the install time nor the "installed" event

Scenario: AC-026c nothing to export
  Given no usage
  When the user opens the summary
  Then "No usage yet." is shown and no file is offered
```
**UI states:** default · preview · empty · error ("The file was not saved. Try again.")
**Notes:** Second in the cut order, after FR-27 (RS-13). If cut, the counts stay on ST5 and testers report them by hand.

### R-027 — Draft from research findings (Could)
**Description:** The user may start a comment draft from selected findings of a finished research result.

**Acceptance criteria**
```gherkin
Scenario: AC-027a two findings
  Given a result with three claims that have sources
  When the user selects two and chooses "Draft with 2 findings"
  Then the draft request contains only those two claims, reasons and sources

Scenario: AC-027b links are the user's choice
  Given the same selection
  When "Include source links" is off
  Then no address is in any draft, and when it is on, addresses come from the registry

Scenario: AC-027c forged or reused request
  Given an intent from another tab, a used intent, an unknown claim or a claim without a source
  When it reaches the worker
  Then it is refused with policy and nothing is sent

Scenario: AC-027d nothing chosen
  Given no finding is selected
  When the user chooses the draft action
  Then "Choose at least one finding." is shown
```
**UI states:** default · selecting · none chosen · drafts · error
**Notes:** First in the cut order.

### R-028 — Drafting happens next to the comment box
**Description:** In in-page mode drafts, their states and all actions shall appear in the page next to the comment box in use, without opening the side panel. In side-panel-only mode they appear in the side panel.

**Acceptance criteria**
```gherkin
Scenario: AC-028a complete in the page
  Given a comment fixture and a reply fixture in in-page mode
  When the user drafts, edits and inserts
  Then the card is directly below the right comment box and the side panel never opened

Scenario: AC-028b comment box closed
  Given a post whose comment box is closed and a finished draft
  When the user chooses "Insert"
  Then "Open the comment box on this post first, then choose Insert. Luddy does not open it for you." is shown and the box stays closed

Scenario: AC-028c the page removes the box
  Given drafts in the card
  When the page redraws and removes the comment box
  Then no error reaches the page and the drafts are in the side panel under "Kept drafts"

Scenario: AC-028d folded and restored
  Given drafts in the card
  When the user presses Esc and activates the trigger again
  Then the same drafts return and focus follows docs/design/accessibility.md §3
```
**UI states:** IP2: ready · target needed · partial · loading · drafts · adjusting · confirm · inserted · copied · insert failed · empty · error · cancelled · no AI
**Notes:** One open card per tab. Opening another folds the first. Layout by container width: 280, 400, 560.

### R-029 — Search source settings
**Description:** The user shall choose the search source on ST2 and enter, test and remove a search service key, with the same storage choices as AI keys.

**Acceptance criteria**
```gherkin
Scenario: AC-029a add a search key
  Given a build that includes Tavily
  When the user enters a key and chooses "Save and test"
  Then the test calls the usage endpoint and no search, and the source becomes Tavily

Scenario: AC-029b refused key
  Given the mock refuses the key
  When the user tests it
  Then E1 names Tavily and the search source does not change

Scenario: AC-029c remove the key
  Given Tavily is the source
  When the user removes the key
  Then the source becomes "none" and the destination line says "No web search: claims only."

Scenario: AC-029d provider without search
  Given Gemini, a custom endpoint or Ollama is active
  When ST2 opens
  Then "Your AI provider's own search" is unavailable but reachable, with its reason
```
**UI states:** default · testing · empty · error · partial (option unavailable)
**Notes:** Closes the gap in FR-14 and FR-19 recorded in architecture §11. Changing the source shows the first-search notice again.

### R-030 — Builds with and without optional parts
**Description:** A build shall contain a declared set of parts: search services (zero or more), Gemini (yes or no), in-page mode (yes or no). Every screen shall be complete and honest for each set. This requirement does not decide S1, Q7, Q8 or C1.

**Acceptance criteria**
```gherkin
Scenario: AC-030a no search service, provider without its own search
  Given a build without a search service and an active Ollama, Gemini or custom endpoint
  When the user opens ST1, ST2, SP2 and ST5
  Then ST1 says before setup that this provider lists claims but does not check them
  And ST2 offers two options and no key form
  And SP2 shows claims "Not verified" with "Switch provider"
  And ST5 has no search key row and the word "Tavily" appears nowhere

Scenario: AC-030b no search service, OpenAI or Anthropic
  Given the same build with OpenAI or Anthropic active
  When the user researches a post
  Then verdicts work through native search as in R-012

Scenario: AC-030c build without Gemini
  Given a build without Gemini
  When OB3 and ST1 open
  Then four providers are offered and the package contains no Gemini address

Scenario: AC-030d a stored choice the build no longer has
  Given stored settings that name a provider, search service or mode missing from this build
  When Luddy starts
  Then that choice is treated as not set up, nothing is sent, and the user is asked to choose again

Scenario: AC-030e replaceable search service
  Given a second, test-only search service that is only an adapter and a description
  When it is added to the build's list
  Then settings, notice, destination line, results and deletion work with it without changing any screen code
```
**UI states:** as the screens named
**Notes:** Default until the project owner decides: a release package leaves out every part whose approval is missing (R-035).

### R-031 — Text that is too long for the model
**Description:** The system shall fit text to the model's limits, say so before sending, and offer a way forward that can succeed.

**Acceptance criteria**
```gherkin
Scenario: AC-031a shortened with notice
  Given a post and comments that exceed the budget of a local model
  When the text is shown in IP2, SP1 or SP2
  Then "Only part of the text will be used…" is visible before sending
  And parts are left out in this order: writing samples from last to first, comments furthest from the target, the end of the post

Scenario: AC-031b samples left out
  Given only writing samples had to be left out
  When the ready state is shown
  Then it says "Your writing samples were left out to make room."

Scenario: AC-031c the essential text alone is too long
  Given a target comment or a draft being adjusted that does not fit
  When the user chooses to send
  Then nothing is sent and E14 is shown

Scenario: AC-031d the model reports that the text is too long
  Given Ollama answers that the input exceeds the context length
  When the request ends
  Then E14 is shown with "Edit text", no "Try again", and the text and drafts are kept

Scenario: AC-031e edit from the page
  Given E14 in the in-page card
  When the user chooses "Edit in side panel"
  Then SP1 opens with the same text ready to edit and nothing is sent
```
**UI states:** default · partial · error E14
**Notes:** Budget formula and limits: architecture §7.4. Ollama requests set `num_ctx`, `truncate: false` and `shift: false`. E14 is defined in RS-02.

### R-032 — Open screens follow settings changes
**Description:** Every open Luddy surface, including a card in the page, shall update when the provider, model, search source, mode or consent changes, without settings being sent to the page unasked.

**Acceptance criteria**
```gherkin
Scenario: AC-032a card updates
  Given an open card that shows OpenAI
  When the user makes Ollama active in Settings
  Then the card receives a signal without any content, asks for its view state and shows the new destination, announced politely

Scenario: AC-032b consent withdrawn or mode changed
  Given an open card with drafts
  When consent is withdrawn or side-panel-only mode is saved
  Then the card and all triggers are removed and any running job is cancelled

Scenario: AC-032c the signal is missed
  Given the signal did not arrive
  When the user chooses "Draft comments"
  Then the worker refuses with destination_changed and the card updates (see AC-020d)

Scenario: AC-032d edits survive
  Given an edited draft in the open card
  When the provider changes
  Then the edited text is unchanged
```
**UI states:** updated · updating (sending action busy until the new line is shown)
**Notes:** Mechanism in RS-03.

### R-033 — Work is kept for the browser session
**Description:** Source text, drafts and results shall be kept per browser tab in session storage, restored when a surface opens again, and gone when Chrome closes.

**Acceptance criteria**
```gherkin
Scenario: AC-033a kept drafts
  Given drafts whose comment box is gone
  When the side panel opens
  Then "Drafts for" with an excerpt is listed with "Copy" and "Discard"

Scenario: AC-033b tab change
  Given results for tab A
  When the user switches to tab B and back
  Then the results for A are shown again and name their post

Scenario: AC-033c limit
  Given 20 workspaces
  When a new one is created
  Then the oldest is removed

Scenario: AC-033d nothing on disk
  Given drafts and post text with marker strings
  When Chrome is closed and the profile folder is searched
  Then no marker is found and a new session starts empty
```
**UI states:** default · kept drafts · empty
**Notes:** Edited text is saved to the workspace after 500 ms without typing and when the card folds.

### R-034 — Ways in, and a panel that explains missing setup
**Description:** Install, toolbar button, shortcut and right-click item shall lead to the right screen, and the side panel shall explain missing setup (SP3).

**Acceptance criteria**
```gherkin
Scenario: AC-034a install
  Given a fresh install
  When Chrome finishes installing
  Then OB1 opens once in a tab, and an update does not open it

Scenario Outline: AC-034b setup needed
  Given <state>
  When the side panel opens
  Then it shows <title> with one action leading to <screen>
  Examples:
    | state             | title                          | screen |
    | no consent        | Luddy is off.                  | OB1    |
    | no mode           | Choose where Luddy appears.    | OB2    |
    | no provider       | Connect an AI to start.        | OB3    |

Scenario: AC-034c settings cannot be read
  Given the settings store fails
  When the side panel opens
  Then "Luddy could not read its settings." is shown with "Try again" and "Open Privacy and data"

Scenario: AC-034d setup finishes elsewhere
  Given the panel shows SP3
  When setup is finished in a tab
  Then the panel shows the tabs without a reload and announces it
```
**UI states:** SP3: default · loading · empty · error · partial
**Notes:** Shortcut `Alt+Shift+L` through `_execute_action`. The menu item appears only on `https://www.linkedin.com/*`.

### R-035 — Release check that fails closed
**Description:** A release package shall be produced only when `release/policy.json` contains every approval the channel needs. Parts without approval are left out.

**Acceptance criteria**
```gherkin
Scenario Outline: AC-035a no package
  Given a policy where <problem> for R1 or R6
  When the beta or public package is requested
  Then the command exits with an error that names the entry and no package file exists
  Examples:
    | problem                                     |
    | the file is missing or not valid            |
    | the entry is missing                        |
    | name, date, decision or evidence is empty   |
    | the decision is "rejected"                  |
    | the entry covers beta and public is asked   |

Scenario: AC-035b parts left out
  Given valid R1 and R6 entries and no Q7, Q8 or C1 entry
  When a package is requested
  Then it is built without Gemini, without any search service and without in-page mode, and the output lists what was left out

Scenario: AC-035c data terms per service
  Given an R6 entry that does not list a provider or search service in the build
  When a package is requested
  Then the command fails and names that service

Scenario: AC-035d development builds are marked
  Given pnpm build without a channel
  When the build finishes
  Then the manifest's version name says "development build, not for release" and no package file is made

Scenario: AC-035e no privacy policy address
  Given a policy with every approval and an empty, relative or plain HTTP privacy policy address in the build settings
  When the beta or public package is requested
  Then the command fails, names the missing address and no package file exists
```
**UI states:** N/A — command line
**Notes:** Only the project owner may add entries. Agents and tests never write to `release/policy.json`; tests use temporary files. The check stops mistakes, not a determined person (architecture §9). It also fails while the privacy policy address is empty (RS-28).

## Resolutions

These settle points where approved documents conflict or leave a gap. Architecture §11 applies in full; this table adds to it and wins where it says so. No approved document was edited. None of these decides R1, R6, Q7, Q8, C1 or S1.

| ID | Point | Resolution |
|---|---|---|
| RS-01 | **When does a loopback custom endpoint "answer as Ollama"?** (architecture gate finding 1) | Only if **both** hold, without a key and within 2 s each: `GET {origin}/` returns 200 with the body exactly `Ollama is running` after trimming, **and** `GET {origin}/api/tags` returns 200 with a `models` array. Then the test or job stops before any text is sent and shows: "This address is Ollama. Set it up under Ollama instead." with "Set up Ollama". If either answer is missing, different, late or an error, the server is **allowed** with the DL12 wording. Basis, read in source on 2026-12-23: Ollama registers that text at `/`; KoboldCpp imitates `/api/tags`, `/api/version` and `/api/show` but does not contain that text. So `/api/version` must not be used as a sign. A server that copies both answers is treated as Ollama and can be used through the Ollama option |
| RS-02 | **Text too long** (architecture gate finding 2) | New code **E14**. Message: "This text is too long for (model). Make it shorter, then try again." Panel: primary action **"Edit text"**, which moves focus to the text field. In-page card: **"Edit in side panel"**, which opens SP1 with the same text. For a draft being adjusted: "Edit draft", focus in the draft field. E14 never offers "Try again". Used when the budget check finds that the essential text does not fit (nothing sent), and when a provider reports it: Ollama, status 400 or a stream error that mentions the context length; OpenAI and OpenAI-compatible, `context_length_exceeded`; Anthropic and Gemini, a 400 that names the prompt or token limit. Anything that cannot be recognised stays E9. This replaces "The screen shows E9" in architecture §7.4 |
| RS-03 | **How an open card learns of a settings change** (architecture gate finding 3) | After every state write the worker sends `state.changed`, which has no fields besides the version and type, to extension pages and, if in-page mode is on, with `chrome.tabs.sendMessage` to LinkedIn tabs found through the granted site access. The card then asks for `page.view-state`, which already returns only labels, model, destination text and limits. Until the answer arrives the sending action is busy. When consent or in-page mode is switched off, the signal goes out **before** the script is unregistered and access is given up, so pages can clean up. The card also asks again when its tab becomes visible. `destinationId` remains the safeguard if a signal is lost |
| RS-04 | **Other local servers may cut text silently** (architecture gate finding 4) | OB3 and ST1 show this for a loopback custom endpoint, before the test: "Luddy cannot see how much text this server accepts and assumes 8,192 tokens. A server set lower may cut the text without saying so. Set its context size to 8,192 or more." Residual risk added for the project owner's review, **not accepted by anyone**: threat T26, medium, because Luddy cannot detect the cut |
| RS-05 | **DL12 line in builds without a search service** (architecture gate finding 4) | A loopback custom endpoint shows, for drafts: "Sends to (host and port), (model). Luddy cannot confirm that it stays on this device." For research the same, then "No web search: claims only." An Ollama model that cannot be identified shows DL12 with the same research ending. DL8 is not used |
| RS-06 | **Lighthouse and the 240 s test in CI** (architecture gate finding 5) | Lighthouse runs on every pull request (`lighthouse` job). The full 240 s job runs in the `nightly` workflow, in Chrome 116 and current Chromium. See `specs/plan.md` §3 |
| RS-07 | **Place of the destination line** (design gate finding 1) | One line per surface. Ready, partial, error and cancelled states: directly above the button that sends. IP2 order is therefore header → notices → text excerpt → destination line → actions. Loading: same place, above Cancel. Drafts and results: directly above the ledger, so that it comes before every action that can send (Shorter, Apply, New drafts, Check this claim, Research again). Every such button refers to it with `aria-describedby` |
| RS-08 | **Place of the text note** (design gate finding 1) | SP1 and SP2: header and tabs → text → **text note** → partial notice if any → destination line → action. The note stays in SP1 Partial and SP2 Ready. It is absent only when Luddy read the text itself and the user has not changed it (ux-spec §6.4) |
| RS-09 | **Button labels** (design gate finding 2) | Labels of buttons start with a verb, use sentence case and have at most 5 words. Allowed exceptions, as a fixed list checked by a test: "I am 18 or older and I agree", "Not now", "New drafts", "Shorter". Radio, tab and status labels are not buttons. Buttons that show progress keep their label |
| RS-10 | **"Check this claim" and "Try again"** (design gate finding 3) | "Check this claim": one claim that was not reached; starts one job for that claim. "Try again": the whole request failed. "Research again": repeats a finished result. "Try again" also stays on SP3, OB1, OB2 and ST screens for saving or reading that failed |
| RS-11 | **"Weekly active tester"** (product gate finding 2) | A tester whose received summary shows at least one `suggestions_shown` or `research_shown` in a given 7-day period, counted from the tester's install day (days 1–7, 8–14 and so on). The north star is the median of used sets over all such tester-weeks |
| RS-12 | **When R1 must be accepted** (product gate finding 1) | Before **beta**, as PRD §7 and §9 say. The brief's "before public release" is not followed |
| RS-13 | **Cut order and FR-26** | FR-27 (Could) is cut first, then FR-26 (Should), then Gemini, then OpenAI-compatible endpoints. FR-26 is built after every Must requirement and before FR-27. Cutting FR-26 changes nothing else: counts and flag stay visible on ST5 |
| RS-14 | **Install date in the summary** | Week-4 retention needs days after install, but the install time is never exported. The `installed` count would reveal it, so it is kept on the device and left out of the file and the preview. The project owner's tester list records the install day that each tester reports. If it is missing, the first date in the summary is used, and the report says so |
| RS-15 | **"Each set counts once"** | The worker counts the first insertion or copy of a set as its use, under the event that happened first. Later uses of the same set are not counted |
| RS-16 | **Messages for `policy` refusals** | `destination_changed`: "Your AI or search settings changed, so nothing was sent. Check where the text goes, then choose again." `consent_missing`: "Luddy is off. Nothing was sent." with "Review and decide". `mode_off`: "In-page mode is off, so nothing was sent." with "Open the side panel". `notice_needed`: shows the first-search notice. `busy`: "Luddy is still working on another request. Wait for it, or cancel it." `rate_limited`: "Too many requests in one minute. Wait a moment, then choose again." `messaging_page`: the SP1 text. `invalid_request`: "Luddy could not use this request. Nothing was sent." |
| RS-17 | **Number of calls** (ADR-0006 asks the screens to state it) | The first-search notice adds, with native search: "Checking one post can take up to 11 AI requests. Five of them search the web, and each of those can run several searches that you pay for." With a search service: "Checking one post can take up to 6 AI requests and 5 searches." Results end with "This check used (n) AI requests and (m) searches.", where (m) is what the provider reports. If it reports none: "This check used (n) AI requests, including web searches." Basis: architecture AR2, by which Anthropic may run 2 searches in one call and OpenAI several |
| RS-18 | **What a search service may do with queries** (architecture Q8) | The service description holds a data notice, shown in the first-search notice and on ST2. For Tavily: "Tavily's terms allow it to keep and use search queries." |
| RS-19 | **What counts as a gap** | Any text of 2 to 80 characters in square brackets, in any language. A false match, such as "[sic]", only costs one confirmation |
| RS-20 | **Draft languages offered** | "Same as the post", then: Arabic, Chinese (Simplified), Chinese (Traditional), Danish, Dutch, English, Finnish, French, German, Hindi, Indonesian, Italian, Japanese, Korean, Norwegian, Polish, Portuguese, Russian, Spanish, Swedish, Thai, Turkish, Ukrainian, Vietnamese. Assumption |
| RS-21 | **Mode choice in a build without in-page mode** | OB2 and ST4 show only the "Side panel only" choice, still not preselected, with: "This version of Luddy works in the side panel only." In-page wording and scripts are not in the package |
| RS-22 | **Messages missing from architecture §7.1** | Added to the contract: `state.changed`; `state.get` (public setup state for the panel); `page.open-panel` with tab `draft` or `research`, replacing `page.research`; the fixed routes of `page.open-setup`; `draft.used` (set ID, insert or copy); `workspace.get`, `workspace.save-edit`, `workspace.discard`; `worker.health`. All follow the same gate rules |
| RS-23 | **Primary actions of request errors inside the page** | The card cannot open Chrome's prompt or settings by itself. "Check key", "Choose a model", "Switch provider", "Show the fix" and "Open settings" send `page.open-setup`, which opens ST1 at that provider |
| RS-24 | **Seed provider for `pnpm dev`** | The OpenAI adapter against the mock, instead of the OpenAI-compatible one named in architecture §9, because the latter can be cut |
| RS-25 | **`pnpm build` without a channel** | Production code with every part included, so that size, manifest and security tests cover all of it. It is marked as a development build and never packaged (AC-035d) |
| RS-26 | **"Health endpoint" in the workflow's foundations** | N/A as HTTP. Its counterpart is `worker.health`: version, build parts and whether storage can be read. SP3 and the smoke test use it |
| RS-27 | **Clipboard refused** | New text in AC-009c; no approved document covered it |
| RS-28 | **Privacy policy address** | OB1 links to a privacy policy, but no address exists yet. It is a build setting that the project owner supplies. Development builds open the draft text from the package; a release package cannot be built while the address is empty |

## Non-functional requirements
NR-001 to NR-015 correspond to NFR-1 to NFR-15 in the PRD. NR-101 to NR-129 correspond to SR-1 to SR-29 in the threat model, whose wording is binding. Commands are defined in `specs/constitution.md` §2.

| ID | Requirement | Measure | Verification |
|---|---|---|---|
| NR-001 | Page impact (NFR-1) | Trigger script ≤ 25 KB gzipped, hard limit 60 KB; no main-thread task > 50 ms and added CLS < 0.01 on the fixture feed | `pnpm size`, `pnpm test:perf` |
| NR-002 | Interface speed (NFR-2) | INP < 200 ms; loading state ≤ 200 ms after activation; extension pages LCP < 2.5 s, FCP < 1.5 s, CLS < 0.1, TBT < 200 ms; per page JS ≤ 300 KB and CSS ≤ 50 KB gzipped; card ≤ 150 KB, font script ≤ 200 KB, worker ≤ 120 KB; Lighthouse performance ≥ 90 | `pnpm test:perf`, `pnpm size`, `pnpm test:lighthouse` |
| NR-003 | Own overhead and limits (NFR-3) | Overhead p95 ≤ 300 ms over 50 mock runs; limits of 60, 120 and 240 s; cancel closes the connection within 1 s | `pnpm test:perf`, contract suite, nightly 240 s test |
| NR-004 | WCAG 2.2 AA (NFR-4) | axe 0 serious or critical on every screen state; Lighthouse accessibility ≥ 95; keyboard path for J1 to J5; reflow at 320 px; all pairs in design-system §2 pass | `pnpm test:a11y`, `pnpm tokens:check`, `pnpm test:lighthouse`; screen readers in QA |
| NR-005 | ASVS 5.0.0 Level 2 where applicable (NFR-5) | Every applicable chapter in threat model §6 has passing evidence or a recorded reason | Security sweep task, then QA |
| NR-006 | Keys and voice protected (NFR-6) | Marker key and marker voice text found in none of: page, messages, console, export, profile folder; never synced | `pnpm test:e2e` marker tests; NR-102, NR-117 |
| NR-007 | Untrusted content (NFR-7) | At least 30 hostile cases; 0 cause an action, a settings change, another destination, a shown invented source or executed markup | `pnpm test:injection` |
| NR-008 | Network limits (NFR-8) | Every request in the mock's log goes to the expected origin; plain HTTP only to `localhost` and `127.0.0.1` | Guarded fetch unit tests; end-to-end log comparison |
| NR-009 | Privacy (NFR-9) | No request to a Luddy host; names and profile links from page details never in a request; content only in session storage | Marker tests in adapter and end-to-end suites |
| NR-010 | Store rules (NFR-10) | Manifest equals the approved snapshot; no remote code; privacy policy with Limited Use statement and permission reasons drafted | `pnpm check:manifest`; document review. Store review itself is not run |
| NR-011 | Works without the provider (NFR-11) | With every provider failing or the browser offline: settings open, page unaffected, drafts kept, provider can be switched | `pnpm test:e2e` |
| NR-012 | Replaceable page logic (NFR-12) | LinkedIn selectors only in `src/features/in-page/infrastructure/linkedin`; fixtures versioned; both versions pass while two exist | `pnpm lint`, adapter tests |
| NR-013 | Offline tests (NFR-13) | Any request to a host other than loopback fails the run; coverage ≥ 80% lines and branches, 100% on the paths in constitution §3 | `pnpm test:coverage`, network guard, gitleaks |
| NR-014 | Chrome 116 and later (NFR-14) | End-to-end suite passes on Chrome for Testing 116 and Playwright's current Chromium | `pnpm test:e2e`, `pnpm test:e2e:116`; branded Chrome and Edge by hand |
| NR-015 | Languages (NFR-15) | No user-facing string outside `src/shared/i18n`; Arabic, Chinese and emoji shown, copied and inserted unchanged; dates through `Intl` | `pnpm lint`, unit and end-to-end tests |
| NR-016 | Quality evaluation kit (PRD §6) | At least 30 synthetic posts, a written rubric and a results sheet exist. The evaluations themselves are **not run** by the automated suite | Kit reviewed by QA; runs assigned below |
| NR-101 | SR-1 sender check | Each message type has tests for allowed and denied sender ID, origin, frame and path | `pnpm test` |
| NR-102 | SR-2 no key or voice in messages | Every response schema lacks a key field; marker search finds nothing | `pnpm test`, `pnpm test:e2e` |
| NR-103 | SR-3 strict schemas and page job limit | Unknown keys and oversized fields rejected; 11th page job in a minute refused | `pnpm test` |
| NR-104 | SR-4 closed shadow root, trusted events | In the production build `shadowRoot` is null and synthetic clicks do nothing | `pnpm test:e2e` |
| NR-105 | SR-5 no LinkedIn control activated | All spies 0; lint rule active | `pnpm test:e2e`, `pnpm lint` |
| NR-106 | SR-6 no reading before activation | Trapped text getters report 0 reads | `pnpm test`, `pnpm test:e2e` |
| NR-107 | SR-7 consent, messaging and notice enforced in the worker | Declined, withdrawn, messaging and notice cases refused | `pnpm test`, `pnpm test:e2e` |
| NR-108 | SR-8 manifest snapshot | Exact match: four permissions, no required hosts, no web-accessible resources, no external connections | `pnpm check:manifest` |
| NR-109 | SR-9 only the shown destination | Redirect refused, cookies omitted, changed provider stops the job | `pnpm test`, `pnpm test:e2e` |
| NR-110 | SR-10 least data per call | Drafting and comparison bodies have no tools; a search body holds one claim only | `pnpm test:contract` |
| NR-111 | SR-11 output validated and cleaned | Invisible and direction-control characters removed; links become gaps; text only | `pnpm test:injection` |
| NR-112 | SR-12 sources only from the search | Unknown IDs and invented addresses dropped | `pnpm test`, `pnpm test:injection` |
| NR-113 | SR-13 verdict rule | 100% branch coverage; claims-only type has no verdict | `pnpm test:coverage`, `pnpm typecheck` |
| NR-114 | SR-14 no remote resources | Request log empty while results render | `pnpm test:e2e` |
| NR-115 | SR-15 CSP and no HTML sinks | CSP in the manifest snapshot; lint rules active; bundle scan finds no `eval` or remote script | `pnpm check:manifest`, `pnpm lint` |
| NR-116 | SR-16 endpoint rules and key origin | Table of hostile addresses refused; changed origin stops the call | `pnpm test` |
| NR-117 | SR-17 encryption at rest | AES-GCM 256, new IV per write, key not extractable; marker absent from the profile folder | `pnpm test`, `pnpm test:e2e` |
| NR-118 | SR-18 complete deletion | Store-list test; empty stores and no optional access after "Delete everything" | `pnpm test`, `pnpm test:e2e` |
| NR-119 | SR-19 allow-listed log fields | Type test; marker search in diagnostics and export | `pnpm typecheck`, `pnpm test` |
| NR-120 | SR-20 `store: false` | Present in every OpenAI and Gemini body | `pnpm test:contract` |
| NR-121 | SR-21 time, size, cancel, no repeat | Slow, endless and 2 MB+ answers end with one request | `pnpm test:contract` |
| NR-122 | SR-22 Ollama origin advice | Only Luddy's origin in the text; no header rewriting in the manifest | `pnpm test`, `pnpm check:manifest` |
| NR-123 | SR-23 supply chain | Secret scan clean; audit without open high or critical; versions pinned, 7-day minimum age; actions pinned to commit SHAs | `pnpm secrets:scan`, `pnpm audit:deps`, CI |
| NR-124 | SR-24 release check | All cases in R-035 | `pnpm test` |
| NR-125 | SR-25 names become roles | Marker names and profile links absent from every message that leaves the page | `pnpm test`, `pnpm test:e2e` |
| NR-126 | SR-26 state only in IndexedDB | Lint rule; a hostile content script cannot restore consent or change provider, on Chrome 116 and current Chromium | `pnpm lint`, `pnpm test:e2e`, `pnpm test:e2e:116` |
| NR-127 | SR-27 honest "on this device" | Cloud, local and unknown models on both provider types; RS-01 cases, including a server that imitates `/api/tags` | `pnpm test:contract` |
| NR-128 | SR-28 text budget | English, Arabic, Chinese and emoji cases; notice before sending; `truncate: false`, `shift: false`; E14 | `pnpm test`, `pnpm test:contract` |
| NR-129 | SR-29 findings intent | Wrong tab, reused intent, unknown claim and missing source refused. Applies only if R-027 is built; if it is cut, the message type is removed and the contract test proves it is refused | `pnpm test` |

## Checks not run by the automated suite
Reported as **not run** until the person named has run them. None may be reported as passed on the strength of a mock.

| Check | Who | Why it is not automated |
|---|---|---|
| The CI workflows themselves (`ci.yml`, `nightly.yml`) | Project owner pushes the repository to GitHub; then QA reads the first runs | CI has not run. Until then the same commands are run locally and reported as local runs |
| Chrome's own permission prompt for LinkedIn and for a provider host | QA, with a synthetic page | Playwright cannot click it |
| Native right-click item on Chrome 116 and current | QA, `scripts/probe-context-menu` | The menu is outside the page |
| Branded Chrome (current and previous) and Edge smoke test | QA | Branded Chrome no longer loads an unpacked extension from the command line |
| Screen readers: NVDA on Windows, VoiceOver on macOS; both systems in general | QA; project owner to supply machines | Not available on the development machine |
| Real Ollama: `truncate`, the "too long" answer, blocked origin, cloud model detection | QA, on a machine with Ollama | Ollama is not installed here |
| Real KoboldCpp or another local server against RS-01 | QA, on such a machine | Checked in source only |
| Each shipped cloud provider and search service with a real key, synthetic text only | Project owner authorises keys and cost | Paid calls and terms (R6, Q7, Q8) |
| LinkedIn's real markup, editor and content security policy (C1) | Project owner, after deciding R1 | No LinkedIn access is allowed |
| Draft quality on ≥ 30 synthetic posts; verdict quality on ≥ 50 public claims | Project owner or QA, with a real model | Needs a model, and evidence for verdicts |
| Moderated test with 5 people; 5 interviews | Project owner | Needs people |
| Store review, legal advice, provider data terms | Project owner | Outside engineering |

## Assumptions to confirm
The project owner has not confirmed any of these: PRD A1 to A9, design D1 to D9, architecture AR1 to AR5, and from this document RS-02, RS-04, RS-11, RS-14, RS-16 to RS-21, RS-27 and RS-28 (new wording, limits or definitions).

## Out of scope
- Everything in PRD §2 "Non-goals" (NG1 to NG9), including private messages, automatic posting, accounts, telemetry, other browsers and other networks.
- A Brave Search adapter, unless the project owner chooses option B of decision S1.
- Any decision on, or acceptance of, R1, R6, Q7, Q8, C1 or S1.
- Marking invented names or figures in drafts (dropped in architecture §11).
- A passphrase for stored keys, IPv6 loopback, HTTP endpoints on a home or office network.
- Publishing to the Chrome Web Store. Release tooling ends with a package that the check allows.
