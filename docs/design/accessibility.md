# Accessibility Plan — Luddy

Target: WCAG 2.2 AA (see `standards/accessibility.md`). It covers every Luddy surface, including the parts shown inside LinkedIn (NFR-4). LinkedIn's own page is outside Luddy's control.

## 1. Contrast
All pairs pass: **yes, 93 pairs in each theme, 0 failures**. Method and per-token values: `docs/design/design-system.md` §2. Computed from `design/tokens.json` with the WCAG 2.x formula and confirmed by reading painted pixels in headless Chromium.

The trigger's outline and focus ring were also computed against four assumed LinkedIn background colours; all are at least 3.56:1 (table in the design system).

The one deliberate exception is `border`, a decorative hairline below 3:1. It never marks the edge of a control on its own.

| Foreground | Against | Needs | Light | Dark | Result |
|---|---|---|---|---|---|
| foreground | background | 4.5:1 | 18.05:1 | 17.13:1 | AA |
| foreground | muted | 4.5:1 | 17.13:1 | 14.12:1 | AA |
| card-foreground | card | 4.5:1 | 18.80:1 | 15.72:1 | AA |
| popover-foreground | popover | 4.5:1 | 18.80:1 | 14.12:1 | AA |
| muted-foreground | background | 4.5:1 | 6.06:1 | 7.58:1 | AA |
| muted-foreground | card | 4.5:1 | 6.31:1 | 6.95:1 | AA |
| muted-foreground | muted | 4.5:1 | 5.75:1 | 6.25:1 | AA |
| muted-foreground | popover | 4.5:1 | 6.31:1 | 6.25:1 | AA |
| muted-foreground | secondary | 4.5:1 | 5.37:1 | 5.31:1 | AA |
| primary-foreground | primary | 4.5:1 | 9.44:1 | 9.79:1 | AA |
| primary-foreground | primary-hover | 4.5:1 | 12.32:1 | 13.04:1 | AA |
| primary | background | 4.5:1 | 9.06:1 | 9.33:1 | AA |
| primary | card | 4.5:1 | 9.44:1 | 8.56:1 | AA |
| primary | muted | 4.5:1 | 8.60:1 | 7.69:1 | AA |
| primary | accent | 4.5:1 | 8.48:1 | 7.67:1 | AA |
| secondary-foreground | secondary | 4.5:1 | 14.67:1 | 12.00:1 | AA |
| accent-foreground | accent | 4.5:1 | 11.06:1 | 10.21:1 | AA |
| foreground | accent | 4.5:1 | 16.88:1 | 14.08:1 | AA |
| muted-foreground | accent | 4.5:1 | 5.67:1 | 6.23:1 | AA |
| destructive-foreground | destructive | 4.5:1 | 6.29:1 | 7.17:1 | AA |
| destructive-foreground | destructive-hover | 4.5:1 | 8.04:1 | 9.07:1 | AA |
| destructive | background | 4.5:1 | 6.04:1 | 6.84:1 | AA |
| destructive | card | 4.5:1 | 6.29:1 | 6.27:1 | AA |
| sidebar-foreground | sidebar | 4.5:1 | 17.13:1 | 17.98:1 | AA |
| muted-foreground | sidebar | 4.5:1 | 5.75:1 | 7.95:1 | AA |
| sidebar-primary | sidebar | 4.5:1 | 8.60:1 | 9.79:1 | AA |
| sidebar-primary-foreground | sidebar-primary | 4.5:1 | 9.44:1 | 9.79:1 | AA |
| sidebar-accent-foreground | sidebar-accent | 4.5:1 | 11.06:1 | 10.21:1 | AA |
| success | background | 4.5:1 | 7.14:1 | 10.51:1 | AA |
| success | card | 4.5:1 | 7.43:1 | 9.64:1 | AA |
| success | success-subtle | 4.5:1 | 6.77:1 | 8.28:1 | AA |
| foreground | success-subtle | 4.5:1 | 17.13:1 | 13.50:1 | AA |
| warning | background | 4.5:1 | 6.70:1 | 10.64:1 | AA |
| warning | card | 4.5:1 | 6.97:1 | 9.77:1 | AA |
| warning | warning-subtle | 4.5:1 | 6.30:1 | 8.33:1 | AA |
| foreground | warning-subtle | 4.5:1 | 16.97:1 | 13.41:1 | AA |
| danger | background | 4.5:1 | 7.72:1 | 8.65:1 | AA |
| danger | card | 4.5:1 | 8.04:1 | 7.93:1 | AA |
| danger | danger-subtle | 4.5:1 | 7.20:1 | 6.88:1 | AA |
| foreground | danger-subtle | 4.5:1 | 16.84:1 | 13.63:1 | AA |
| info | background | 4.5:1 | 7.22:1 | 10.76:1 | AA |
| info | card | 4.5:1 | 7.52:1 | 9.87:1 | AA |
| info | info-subtle | 4.5:1 | 6.85:1 | 8.24:1 | AA |
| foreground | info-subtle | 4.5:1 | 17.13:1 | 13.12:1 | AA |
| muted-foreground | success-subtle | 4.5:1 | 5.75:1 | 5.97:1 | AA |
| primary | success-subtle | 4.5:1 | 8.60:1 | 7.35:1 | AA |
| muted-foreground | warning-subtle | 4.5:1 | 5.70:1 | 5.93:1 | AA |
| primary | warning-subtle | 4.5:1 | 8.52:1 | 7.31:1 | AA |
| muted-foreground | danger-subtle | 4.5:1 | 5.65:1 | 6.03:1 | AA |
| primary | danger-subtle | 4.5:1 | 8.45:1 | 7.43:1 | AA |
| muted-foreground | info-subtle | 4.5:1 | 5.75:1 | 5.80:1 | AA |
| primary | info-subtle | 4.5:1 | 8.60:1 | 7.15:1 | AA |
| verdict-supported | background | 4.5:1 | 7.14:1 | 10.51:1 | AA |
| verdict-supported | card | 4.5:1 | 7.43:1 | 9.64:1 | AA |
| verdict-disputed | background | 4.5:1 | 7.72:1 | 8.65:1 | AA |
| verdict-disputed | card | 4.5:1 | 8.04:1 | 7.93:1 | AA |
| verdict-mixed | background | 4.5:1 | 6.70:1 | 10.64:1 | AA |
| verdict-mixed | card | 4.5:1 | 6.97:1 | 9.77:1 | AA |
| verdict-insufficient | background | 4.5:1 | 6.06:1 | 7.58:1 | AA |
| verdict-insufficient | card | 4.5:1 | 6.31:1 | 6.95:1 | AA |
| verdict-unverified | background | 4.5:1 | 6.06:1 | 7.58:1 | AA |
| verdict-unverified | card | 4.5:1 | 6.31:1 | 6.95:1 | AA |
| input | background | 3:1 | 3.82:1 | 4.72:1 | AA |
| input | card | 3:1 | 3.98:1 | 4.33:1 | AA |
| input | muted | 3:1 | 3.63:1 | 3.89:1 | AA |
| input | popover | 3:1 | 3.98:1 | 3.89:1 | AA |
| ring | background | 3:1 | 4.47:1 | 6.62:1 | AA |
| ring | card | 3:1 | 4.66:1 | 6.07:1 | AA |
| ring | muted | 3:1 | 4.24:1 | 5.45:1 | AA |
| ring | popover | 3:1 | 4.66:1 | 5.45:1 | AA |
| ring | accent | 3:1 | 4.18:1 | 5.44:1 | AA |
| ring | secondary | 3:1 | 3.96:1 | 4.64:1 | AA |
| sidebar-ring | sidebar | 3:1 | 4.24:1 | 6.94:1 | AA |
| primary | card | 3:1 | 9.44:1 | 8.56:1 | AA |
| input | accent | 3:1 | 3.57:1 | 3.88:1 | AA |
| input | success-subtle | 3:1 | 3.63:1 | 3.72:1 | AA |
| ring | success-subtle | 3:1 | 4.24:1 | 5.22:1 | AA |
| input | warning-subtle | 3:1 | 3.59:1 | 3.70:1 | AA |
| ring | warning-subtle | 3:1 | 4.20:1 | 5.18:1 | AA |
| input | danger-subtle | 3:1 | 3.56:1 | 3.76:1 | AA |
| ring | danger-subtle | 3:1 | 4.17:1 | 5.27:1 | AA |
| input | info-subtle | 3:1 | 3.63:1 | 3.62:1 | AA |
| ring | info-subtle | 3:1 | 4.24:1 | 5.07:1 | AA |
| chart-1 | card | 3:1 | 6.80:1 | 6.07:1 | AA |
| chart-1 | background | 3:1 | 6.53:1 | 6.62:1 | AA |
| chart-2 | card | 3:1 | 7.52:1 | 9.87:1 | AA |
| chart-2 | background | 3:1 | 7.22:1 | 10.76:1 | AA |
| chart-3 | card | 3:1 | 6.97:1 | 9.77:1 | AA |
| chart-3 | background | 3:1 | 6.70:1 | 10.64:1 | AA |
| chart-4 | card | 3:1 | 7.43:1 | 9.64:1 | AA |
| chart-4 | background | 3:1 | 7.14:1 | 10.51:1 | AA |
| chart-5 | card | 3:1 | 3.98:1 | 6.95:1 | AA |
| chart-5 | background | 3:1 | 3.82:1 | 7.58:1 | AA |

Beyond colour:
- Verdicts use icon shape, written label and colour. The label alone is enough.
- Selected tabs and choices also change weight, rule or mark.
- In forced-colours mode, borders and focus use system colours; icons use `currentColor`; the Luddy mark keeps its text name.

## 2. Focus & targets
- Focus indicator: 2 px solid `ring` with a 2 px gap in Luddy's `background`, on `:focus-visible`. Lowest measured ratio is 3.96:1. No half-opacity ring.
- Minimum target size: 24×24 CSS px for everything; buttons 32–44 px; the trigger 28 px; onboarding actions 44 px. Links inside a sentence are exempt but have 1.55 line height; source links in a list have at least 24 px of height.
- Sticky elements do not obscure focus: Luddy has no sticky or fixed elements. LinkedIn's sticky header can cover in-page focus, so the card sets `scroll-margin-top` from the height of that header when it can be measured, or 80 px.

## 3. Keyboard interaction map
| Component / screen | Keys | Behaviour | APG pattern |
|---|---|---|---|
| Luddy trigger | Tab, Enter, Space | In the tab order beside the comment box. Opens or folds the card; `aria-expanded` follows | Disclosure |
| Draft card | Tab, Shift+Tab, Esc | On opening, focus moves to the card's heading. Tab leaves the card normally: it is not modal and never traps focus. Esc cancels an open inline question first, then folds the card and returns focus to the trigger. Drafts are kept | Region with Disclosure |
| Draft accordion | Tab, Enter, Space | Opens one draft and closes the others. Focus stays on the header | Accordion |
| Draft field | Standard text keys | Tab leaves the field. Keys do not reach LinkedIn's shortcuts | Native `textarea` |
| Fill-in notice | Enter, Space on "Go to it" | Moves focus to the draft field with the gap selected | Button |
| Inline question (replace text, gap left, lose edits) | Tab, Enter, Space, Esc | Focus moves to the question text; the choice that keeps the user's text comes first ("Add after it", "Fill it in", "Keep editing"); Esc cancels and returns to the button that opened it | Group with label |
| Change tone | Arrow keys, Tab, Enter | Arrows choose; nothing is sent until Apply | Radio Group |
| Insert | Enter, Space | Focus moves to LinkedIn's comment box after the text is placed. This is expected, because the next step is to check and post there | Button |
| Side panel tabs | Arrows, Home, End, Enter, Space | Arrows move focus; Enter or Space shows the tab | Tabs, manual activation |
| Mode, provider and storage choices | Arrows, Space, Tab | With nothing selected, Tab reaches the first option; Space selects | Radio Group |
| Select | Enter, Space, arrows, type-ahead, Esc | Esc closes and returns focus | Select-only Combobox / Listbox |
| Checkbox (FR-27) | Space | Toggles a finding | Checkbox |
| Alert dialog | Tab, Shift+Tab, Esc | Focus is held inside and starts on Cancel; Esc cancels; focus returns to the opener, or to the next row if it was deleted | Alert Dialog (Modal) |
| Settings navigation | Tab, Enter | Links; `aria-current="page"` | Navigation landmark |
| Command block | Tab, Enter | Text can be selected; Copy is a button | Button |
| Global | `Alt+Shift+L` | Opens the side panel; can be changed or removed in Chrome | N/A |

**Focus when content changes**
- Starting a request: focus moves from the action to Cancel, because the action is replaced.
- Results arrive: if focus is still on Cancel, it moves to the results heading. If the user has gone elsewhere, focus is not moved and the result is only announced.
- An error replaces Cancel: focus moves to the error title.
- Side panel opened from the page: focus goes to the panel only if Chrome does so. The page announces "Research opened in the side panel".

## 4. Structure per key screen
| Screen | Landmarks | Heading outline | Live regions |
|---|---|---|---|
| IP1 trigger | None added | None | None |
| IP2 draft card | `section` named "Luddy drafts" inside LinkedIn's page | h2 "Comment on this post" or "Reply to this comment" > h3 per draft | One polite region, created empty when the card opens |
| SP1 draft | header, main (the tab list and tab panels are inside main; no `nav`) | h1 Luddy > h2 Draft a comment or reply > h3 per draft | Polite: loading, results, copied. Errors: alert |
| SP2 research | header, main (the tab list and tab panels are inside main; no `nav`) | h1 Luddy > h2 Research > h3 Summary, Claims, Opinions > h4 "Claim 2: Disputed" | Polite: one message per step, then the count in words |
| SP3 setup needed | header, main | h1 Luddy > h2 state title | Polite: setup finished |
| OB1 disclosure | header, main, footer | h1 Before you start > h2 for each of the five points | Alert: could not save |
| OB2 mode | header, main, footer | h1 Where should Luddy appear? | Polite: waiting for permission. Alert: denied |
| OB3 connect | header, main, footer | h1 Connect an AI > h2 provider name | Polite: testing, connected. Alert: failed |
| OB4 voice, finish | header, main, footer | h1 How should drafts sound? then h1 Luddy is ready | Polite: saved |
| ST1–ST4 | header, nav "Settings", main | h1 page name > h2 sections | Polite: saved. Alert: failed |
| ST5 privacy and data | header, nav "Settings", main | h1 Privacy and data > h2 Stored on this device, Usage summary, What you agreed to, Delete everything > h3 per item | Polite: deleted |

- Extension pages have `lang="en"`, a unique title such as "AI providers – Luddy settings", and a skip link. The side panel's header is short, but it has a skip link past the tabs too.
- In SP1 and SP2 the text note and the destination line come before the sending button in reading order, and the button refers to both with `aria-describedby`. In IP2 the button refers to the destination line.
- Drafts, claims and quotes have `dir="auto"`, and `lang` when the language is known.
- Help is in the same place on every extension page: the disclosure and privacy link in the footer (3.2.6).

## 5. Motion & media
- Reduced motion: no movement, no skeleton pulse, no smooth scrolling. State changes are instant and carried by text.
- No flashing, no autoplay, no parallax. "Copied" is the only text that disappears by itself, and nothing depends on it.
- Request time limits of 60 and 120 seconds come from the provider call, not from the user's reading or typing.
- Captions/transcripts: N/A — Luddy has no audio or video.

## 6. Forms & errors
- Every field has a visible label above it. Placeholders are never labels.
- Optional fields say "(optional)". In forms where all fields are optional, the introduction says so as well.
- Help text comes before the control and is linked with `aria-describedby`.
- Checked on blur, then live once an error shows. On submit, focus moves to the first invalid field. No separate summary, because forms are short (at most seven fields, on the voice screen).
- Errors are text with an icon, linked with `aria-describedby` and `aria-invalid`, and say how to fix the problem.
- Text is never entered twice in one flow (3.3.7): the post text carries over between Draft and Research, and failures keep input.
- Key fields allow paste and password managers, and have a Show button (3.3.8).
- Unavailable options stay reachable and give the reason.

## 7. Testing plan
Nothing here has been run on a product build, because none exists. Only token contrast has been measured.

| Check | Tool | Owner | Stage |
|---|---|---|---|
| Token contrast, both themes | Script over `design/tokens.json` in CI | Implementer | implementation (CI) |
| Automated scan, 0 serious or critical | axe-core in Playwright on every screen and state. It must reach inside the in-page card; if the closed shadow root prevents this, use an open root in test builds only | Implementer | implementation (CI) |
| Lint | eslint-plugin-jsx-a11y | Implementer | implementation (CI) |
| Lighthouse accessibility ≥ 95 | Lighthouse on extension pages, where supported | QA | qa |
| Keyboard walkthrough of J1–J5 in both modes | Manual, on fixture pages | QA | qa |
| Focus inside a fixture dialog that traps focus | Playwright and manual | QA | qa |
| Screen reader: J1, J3 and J4 | NVDA with Chrome on Windows; VoiceOver with Chrome on macOS. TalkBack N/A: desktop only | QA | qa |
| Zoom/reflow 200% / 400% and text spacing | Browser, plus the side panel at 320 px and the card at 280 px | QA | qa |
| Reduced motion, forced colours, light and dark | DevTools emulation | QA | qa |
| Right-to-left draft and claim | Fixture text in Arabic | QA | qa |

## 8. Known risks
| Risk | Mitigation |
|---|---|
| LinkedIn may trap focus in its own dialogs and miss controls inside Luddy's shadow root | Test on a trapping fixture. If the card cannot be reached, the side panel gives the same drafts with Copy |
| LinkedIn may redraw the comment box and remove the card while it has focus | Drafts stay in memory. The side panel shows "Kept drafts". Focus is not forced elsewhere |
| ID references such as `aria-controls` do not cross a shadow root | Keep each trigger–card pair in one shadow root, or leave out `aria-controls` and rely on `aria-expanded` and focus movement |
| One extra tab stop for each post in the feed | One control per post, small and predictable. Side-panel-only mode adds none |
| Heading levels in the card may not fit LinkedIn's outline | Fixed h2 and h3 inside a named region; checked with a screen reader |
| Long sources and domains at 320 px | Wrap anywhere; never cut off without the full text being available |
| Reading level of the consent text | Short sentences and five headings; tested in the moderated study (`docs/design/ux-spec.md` §8) |
