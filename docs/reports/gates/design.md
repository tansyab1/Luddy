# Gate report — design
Gate: design_approved  Stage: design  Result: PASS

Review 2, replacing review 1 (FAIL: 2 major, 6 minor). `docs/design/ux-spec.md`, `docs/design/design-system.md` (v0.1.1) and `docs/design/accessibility.md` were re-read in full. `design/tokens.json` was parsed again by script. Judged against `docs/product/prd.md` v0.2, `docs/idea.md`, both listed standards and the templates.

No blocker or major findings. Three minor findings, all wording or placement.

## Status of review 1 findings

| # | Severity | Status | Evidence |
|---|---|---|---|
| 1. Destination line omitted model and cloud plus Tavily (FR-20) | major | Fixed | ux-spec §6.3 has 13 setups, each with drafts and research copy that names provider (or host) and model. DL2, DL7 and DL10 cover two outside services. Shown in every state of IP2, SP1 and SP2, and in OB3 and ST1. DL12 treats an unclear Ollama model as leaving the device. DL13 (no provider or model) says nothing can be sent and replaces the sending action |
| 2. Private-message note missing on the main route (FR-24) | major | Fixed | ux-spec §6.4: one non-dismissible note in Empty and Ready on SP1 and SP2, naming the right-click route. "Use selection in Luddy" also refuses text from messaging pages when Chrome supplies the page address |
| 3. "Collects nothing" on the consent screen | minor | Fixed | OB1 point 2: sends nothing to its makers; keeps settings, install time and content-free counts on the device. Matches ST5 |
| 4. Order of choices in inline questions | minor | Fixed | "Add after it", "Keep editing" and "Fill it in" come first in IP2, the J1 flow, §6.1 and accessibility §3 |
| 5. Destination line at 12 px | minor | Fixed | design-system §3 and the token descriptions: 14 px. 12 px is left for the footer reminder and step counts |
| 6. Contrast pairs missing | minor | Fixed | 93 pairs plus a table against assumed LinkedIn colours; recomputed below |
| 7. Label length, Select rule, tabs in `nav` | minor | Fixed | Up to 5 words, with the consent button as the exception; Select from 5 short options; tab list inside `main` in both documents. A new wording slip is finding 2 below |
| 8. E13 and `pageUrl` handover | minor | Fixed | E13 in the card opens ST1. ux-spec §9 cites Chrome's documentation, checked below |

## Checklist

| Item | Result | Evidence |
|---|---|---|
| Artifacts `ok` in `orchestrator.py check design` | PASS | Re-run: all four `ok` |
| Style direction, references, brand attributes, anti-goals | PASS | design-system §1 |
| Default stack; customised theme; licence table | PASS | shadcn/ui on Radix, Inter, Lucide; mulberry primary and ring, own chart palette, 6 px radius; licence table covers every named asset |
| Every journey has a flow | PASS | ux-spec §3, J1 to J5 |
| Every screen has default, loading, empty and error states | PASS | ux-spec §5, all 14 screens. OB1 documents Declined in place of empty, with a reason |
| `tokens.json` valid DTCG, tiers, light and dark | PASS | 206 typed tokens; every alias resolves; the same 47 semantic names in light and dark; all required shadcn variables; hex and gamut correct. Checked by script, not with an official schema validator |
| Contrast measured; all meet AA | PASS | 93 pairs per theme recomputed, 0 failures, at most 0.005 from the documented figures. Tables in both documents are identical. All eight host-page ratios match |
| Type scale, spacing, grid, motion, reduced motion | PASS | design-system §3 to §5 |
| Component inventory with states, variants, APG pattern | PASS | design-system §7: 14 shadcn components and 12 compositions; `DestinationLine` has six variants, which cover all 13 setups |
| Responsive behaviour at 320/768/1024/1440 | PASS | ux-spec §4.1 and each screen; the surface is named for each width |
| UI-facing FRs covered and consistent with the PRD | PASS | FR-16 OB1; FR-17 OB2, nothing preselected; FR-20 §6.3; FR-24 SP1, SP2 and §6.4; FR-28 IP2. Remaining PRD gaps are listed below |
| Consent flow honest | PASS | Five points in full; the button states age and agreement; "Not now" has equal size; the statements on names and local storage are accurate |
| Feasible in a closed shadow root and the side panel | PASS | No in-page portals; permission prompts only from extension pages or the panel. Paper review; nothing was run in Chrome |
| Standard: `design-system.md`, including §11 | PASS | All eight §11 items are met; components have purpose, anatomy, variants, sizes, states, content rules, accessibility and API |
| Standard: `accessibility.md` §5 deliverables | PASS | Contrast, focus, targets, keyboard map, landmarks and risks; tests are marked as not run |
| Templates: all sections kept | PASS | All three documents |
| No placeholders or vague filler | PASS | Search for `{{`, "TBD", "TODO", "as needed" and "etc.": 0 matches |
| Cross-references and counts | PASS | §6.3, §6.4, E1–E13, 13 setups, 93 pairs and version 0.1.1 agree across files. No text still says 76 pairs |

## Documentation links checked
All four pages opened on 2026-12-23 and support the claims made.

- **C1:** lists the APIs content scripts can use directly; `chrome.permissions` is not among them.
- **C2:** permission requests must come from inside a user gesture.
- **C3:** `pageUrl` is an optional string, the URL of the page where the item was clicked. It states no permission requirement, as the design says.
- **C4:** `activeTab` is granted by an action, a context menu item or a shortcut, includes the tab's URL, and ends when the user leaves the site or closes the tab.

## Findings

1. **minor** — `docs/design/ux-spec.md` IP2 and SP2 layout against §6.3 and §6.4. §6.3 puts the destination line "directly above the action that sends", but IP2's order puts it under the header, with notices and body between. SP2's layout line leaves out the text note. Neither says whether the note stays in SP1's Partial state ("Only part of the text will be used"), which also comes before sending.
   **Fix:** choose one position for the line in IP2, add the note to SP2's layout, and say that the note stays in Partial.
2. **minor** — `docs/design/design-system.md` §7. The revised rule says button labels start with a verb, with one exception. "Not now", "New drafts" and "Shorter" do not.
   **Fix:** say "start with a verb where possible", or change the labels.
3. **minor** — `docs/design/ux-spec.md` J3 flow. For claims that fail, the diagram says "Try again"; SP2 says "Check this claim". Present in v0.1.0 and missed in review 1.
   **Fix:** use "Check this claim" in the diagram.

## PRD follow-up
None of these blocks architecture. Update the PRD through the product owner before specification.

- **FR-24 in side-panel-only mode:** say what "inactive" means for pasted text, which cannot be tied to a page. The architect must test whether `pageUrl` arrives without site access in the oldest supported Chrome. If it does not, the note is the only safeguard on the right-click route too.
- **FR-25:** add install time, settings and mode to the list of data.
- **FR-11:** name the side panel once the project owner confirms A2.
- **FR-14 or FR-19:** require entering, testing and removing the Tavily key.
- **FR-16 (d):** optionally add that selected or pasted text is sent as it is.

## Risks accepted
The three minor findings do not block. Fix them before specification, so that acceptance criteria are written from consistent text.

Not verified: rendering, keyboard and screen reader behaviour (no build exists), the worker's headless Chromium checks, current shadcn CLI options, and LinkedIn's real page colours. Assumptions D1 to D9 still need the project owner's confirmation, and this review does not accept R1 (LinkedIn account restriction) on the owner's behalf.

## Reviewer
`gate-reviewer`, 2026-12-23
