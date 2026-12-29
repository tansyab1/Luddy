# Accessibility Standard

Target: **WCAG 2.2 Level AA** for web; platform accessibility guidelines (Apple HIG, Material/Android) for native. Accessibility is designed in the design stage, built in implementation and verified in QA — it is never a late fix.

## 1. Perceivable

- Text contrast ≥ **4.5:1** (large text ≥ 24px or 18.66px bold: ≥ **3:1**). UI components, icons and focus indicators ≥ **3:1** against adjacent colours.
- Colour is never the only carrier of meaning (add icon, text or pattern).
- All meaningful images have alt text; decorative images use `alt=""` / `aria-hidden`.
- Video has captions; audio has transcripts.
- Content reflows at 320 CSS px and 400% zoom without loss or two-dimensional scrolling.
- Text can be resized to 200% and spacing overridden (WCAG 1.4.12) without breaking.

## 2. Operable

- Everything works with keyboard alone; logical tab order; no keyboard traps.
- Visible `:focus-visible` indicator on every interactive element; focus not obscured by sticky headers (2.4.11).
- Target size ≥ **24×24 CSS px** (2.5.8); prefer 44×44 for primary touch targets.
- Dragging interactions have a single-pointer alternative (2.5.7).
- No content flashes more than 3 times per second. Motion respects `prefers-reduced-motion`.
- Time limits can be extended or turned off. Skip link to main content.

## 3. Understandable

- `lang` attribute set; page titles unique and descriptive.
- Every input has a visible label; instructions before the field; errors identified in text, linked to the field (`aria-describedby`), with a fix suggestion.
- Consistent navigation and component behaviour across screens (3.2.6 consistent help).
- Don't require re-entering information already provided in the same flow (3.3.7). Authentication doesn't rely on cognitive tests alone (3.3.8).

## 4. Robust

- Semantic HTML first (`button`, `a`, `nav`, `main`, `label`, headings in order). ARIA only when no native element fits, and following the WAI-ARIA Authoring Practices pattern.
- Dynamic updates announced via live regions when relevant (toasts, async results).
- Custom components expose correct role, name, state and value.

## 5. Design-stage deliverables (`docs/design/accessibility.md`)

- Contrast table for all semantic colour pairs (light + dark).
- Focus style spec, target sizes, reduced-motion behaviour.
- Keyboard interaction map for custom components (menus, dialogs, comboboxes, tabs, data grids).
- Heading/landmark outline for key screens.
- Known risks and how they are mitigated.

## 6. Verification

| Check | When | Tool |
|---|---|---|
| Automated scan (0 serious/critical violations) | CI on every PR touching UI | axe-core (`@axe-core/playwright`), eslint-plugin-jsx-a11y |
| Lighthouse accessibility ≥ 95 | QA | Lighthouse / Chrome DevTools |
| Keyboard-only walkthrough of every core journey | QA | manual |
| Screen reader smoke test | QA | VoiceOver (macOS/iOS), NVDA (Windows), TalkBack (Android) |
| Zoom 200% / 400% reflow | QA | browser |
| Reduced motion | QA | OS setting / DevTools emulation |

Automated tools catch roughly a third of issues; the manual checks are mandatory for release.

## 7. Severity for QA triage

- **Blocker**: a core journey cannot be completed with keyboard or screen reader.
- **Critical**: contrast failures on primary content, missing labels on required inputs, focus trap.
- **Major**: missing announcements, illogical focus order, small targets on primary actions.
- **Minor**: redundant ARIA, non-ideal alt text.
