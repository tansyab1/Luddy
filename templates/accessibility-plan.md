# Accessibility Plan — {{Product name}}

Target: WCAG 2.2 AA (see `standards/accessibility.md`).

## 1. Contrast
Link or copy the semantic contrast table from `docs/design/design-system.md`. All pairs pass: {{yes / list exceptions + fix}}.

## 2. Focus & targets
- Focus indicator: {{spec, e.g. 2px solid color.focus.ring, 2px offset}}
- Minimum target size: {{24×24 / 44×44 for primary touch}}
- Sticky elements do not obscure focus: {{how}}

## 3. Keyboard interaction map
| Component / screen | Keys | Behaviour | APG pattern |
|---|---|---|---|
| {{Dialog}} | Esc, Tab, Shift+Tab | {{close, trap focus, return focus to trigger}} | Dialog (Modal) |

## 4. Structure per key screen
| Screen | Landmarks | Heading outline | Live regions |
|---|---|---|---|
| {{S1}} | header, nav, main, footer | h1 {{…}} > h2 {{…}} | {{toast region}} |

## 5. Motion & media
- Reduced motion: {{behaviour}}
- Captions/transcripts: {{plan or N/A}}

## 6. Forms & errors
{{Label strategy, required indication, inline vs on-submit validation, error summary, aria-describedby usage.}}

## 7. Testing plan
| Check | Tool | Owner | Stage |
|---|---|---|---|
| Automated scan | axe-core in Playwright | {{dev}} | implementation (CI) |
| Keyboard walkthrough | manual | {{QA}} | qa |
| Screen reader | {{VoiceOver/NVDA/TalkBack}} | {{QA}} | qa |
| Zoom/reflow 200%/400% | browser | {{QA}} | qa |

## 8. Known risks
| Risk | Mitigation |
|---|---|
| {{e.g. drag-and-drop board}} | {{keyboard move actions + announcements}} |
