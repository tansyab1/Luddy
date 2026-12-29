# Design System — Luddy

Follows `standards/design-system.md`. Tokens: `design/tokens.json` (DTCG 2025.10 format, source of truth).

| Field | Value |
|---|---|
| Owner | UX designer (BMAD UX role); the project owner confirms the direction |
| Version | 0.1.1 |
| Themes | Light and dark. Extension pages follow the operating system. In-page UI follows the theme LinkedIn is showing |
| Token build | One build script, two outputs from `design/tokens.json`: (1) extension pages: `:root` and `.dark` variables plus `@theme inline`, in rem; (2) in-page UI: `:host` and `:host([data-theme="dark"])` variables, with every rem converted to px at 16 px. The second output is needed because rem inside a shadow root follows LinkedIn's root font size |
| Component base | shadcn/ui (Radix + Tailwind v4). Initialise with `-b radix`, because the CLI now offers Base UI, Radix and React Aria. `components.json`: `cssVariables: true`, baseColor `mauve`, then replaced by the theme below. Style: the CLI's current non-deprecated Radix style, pinned in `specs/constitution.md` because it cannot change after init |
| Font | Inter variable (SIL OFL 1.1), Latin, Latin Extended and Vietnamese subsets, bundled in the extension package; no web request. Mono: system monospace stack, no font file |
| Icons | Lucide (ISC) |

## Third-party assets & licences
| Asset | Source | Licence | Commercial use |
|---|---|---|---|
| shadcn/ui | ui.shadcn.com | MIT | Yes |
| Radix UI primitives | radix-ui.com | MIT | Yes |
| Tailwind CSS v4 | tailwindcss.com | MIT | Yes |
| Inter (`@fontsource-variable/inter`) | rsms.me/inter | SIL OFL 1.1; the licence file ships in the package | Yes |
| Lucide (`lucide-react`) | lucide.dev | ISC | Yes |
| React Hook Form, Zod | react-hook-form.com, zod.dev | MIT | Yes |
| Luddy mark | Original, defined in §6 | Owned by the project | Yes |
| LinkedIn, OpenAI, Anthropic, Google, Ollama, Tavily logos | Not used; names appear as plain text only | N/A | N/A |

## 1. Direction
- Style direction: **annotated margin**. Swiss/International typography applied to the craft of marginal notes. Luddy is the note beside the text, not another feed. Content sits in a two-column ledger: a narrow margin column holds a number or status mark, and a wider column holds the words. Hairline rules separate entries; one heavy rule opens a list of evidence.
- Brand attributes: **thoughtful**, **credible**, **unobtrusive**.
- How they settle trade-offs: thoughtful means one decision at a time and no urgency; credible means the source is as visible as the verdict; unobtrusive means that Luddy stays one small control until asked.
- Anti-goals: anything that looks like LinkedIn (its blue, its logo, its button shapes or its "in" lettering); AI cliches (violet gradients, sparkles, glowing borders, robot faces); a chatbot window; grids of identical floating cards; scores, streaks or pressure to comment more; a verdict that shouts louder than its evidence.

Mulberry, the primary hue (340), is an editor's pen colour. It is far from LinkedIn's blue and separate from every status hue (green 158, amber 70–80, rust 29–30, teal 205–215), so brand never reads as a verdict. Neutrals carry a trace of the same family (hue 325, chroma 0.011 or less).

References were chosen from general product knowledge and were not re-inspected for this document.

| Reference | What we borrow |
|---|---|
| Grammarly inline assistant | One small control near the text field that expands on request, then gets out of the way |
| Perplexity answers | Numbered sources attached to the statement they support |
| GOV.UK service pages | One question per screen, plain-language consent, errors that say how to fix the problem |
| Tufte-style sidenotes and printed footnotes | The margin column, raised numerals and evidence set beside the claim |

## 2. Color
### Primitives
Six ramps in `primitive` in `design/tokens.json`: `neutral` 0–1000 (15 steps), `mulberry` 50–900 (10 steps), and short ramps for `green`, `amber`, `rust` and `lagoon`. Components never use primitives.

### Semantic roles & contrast
**Method.** A script read `design/tokens.json`, resolved each alias, converted OKLCH to linear sRGB with the published OKLab matrices, checked that every colour is inside the sRGB gamut, rounded to 8-bit sRGB, and applied the WCAG 2.x relative luminance and ratio formula. The same pairs were then painted on a canvas in headless Chromium and read back as pixels. **Result: 93 pairs in each theme, 0 failures; the largest difference between the two methods was 0.008.** Measured 2026-12-23. All tokens are opaque, so no blending is involved.

| Token | Light value | Dark value | On / against | Contrast (L / D) | Passes |
|---|---|---|---|---|---|
| foreground | `oklch(0.18 0.007 325)` | `oklch(0.968 0.003 325)` | background and muted | 18.05:1 / 17.13:1; 17.13:1 / 14.12:1 | AA |
| card-foreground | `oklch(0.18 0.007 325)` | `oklch(0.968 0.003 325)` | card | 18.80:1 / 15.72:1 | AA |
| popover-foreground | `oklch(0.18 0.007 325)` | `oklch(0.968 0.003 325)` | popover | 18.80:1 / 14.12:1 | AA |
| muted-foreground | `oklch(0.49 0.011 325)` | `oklch(0.72 0.009 325)` | background and muted | 6.06:1 / 7.58:1; 5.75:1 / 6.25:1 | AA |
| primary-foreground | `oklch(1 0 0)` | `oklch(0.15 0.006 325)` | primary and primary-hover | 9.44:1 / 9.79:1; 12.32:1 / 13.04:1 | AA |
| primary | `oklch(0.41 0.125 340)` | `oklch(0.79 0.095 340)` | background and card | 9.06:1 / 9.33:1; 9.44:1 / 8.56:1 | AA |
| secondary-foreground | `oklch(0.222 0.008 325)` | `oklch(0.968 0.003 325)` | secondary | 14.67:1 / 12.00:1 | AA |
| accent-foreground | `oklch(0.34 0.1 340)` | `oklch(0.87 0.055 340)` | accent | 11.06:1 / 10.21:1 | AA |
| destructive | `oklch(0.51 0.18 29)` | `oklch(0.71 0.15 30)` | background and card | 6.04:1 / 6.84:1; 6.29:1 / 6.27:1 | AA |
| destructive-foreground | `oklch(1 0 0)` | `oklch(0.15 0.006 325)` | destructive | 6.29:1 / 7.17:1 | AA |
| ring | `oklch(0.58 0.15 340)` | `oklch(0.7 0.13 340)` | background and card (3:1) | 4.47:1 / 6.62:1; 4.66:1 / 6.07:1 | AA |
| input | `oklch(0.6 0.01 325)` | `oklch(0.6 0.01 325)` | background and card (3:1) | 3.82:1 / 4.72:1; 3.98:1 / 4.33:1 | AA |
| success | `oklch(0.44 0.09 158)` | `oklch(0.8 0.115 158)` | background and success-subtle | 7.14:1 / 10.51:1; 6.77:1 / 8.28:1 | AA |
| warning | `oklch(0.47 0.095 70)` | `oklch(0.82 0.12 80)` | background and warning-subtle | 6.70:1 / 10.64:1; 6.30:1 / 8.33:1 | AA |
| danger | `oklch(0.45 0.16 29)` | `oklch(0.77 0.12 30)` | background and danger-subtle | 7.72:1 / 8.65:1; 7.20:1 / 6.88:1 | AA |
| info | `oklch(0.44 0.075 215)` | `oklch(0.81 0.09 205)` | background and info-subtle | 7.22:1 / 10.76:1; 6.85:1 / 8.24:1 | AA |
| background (surface) | `oklch(0.985 0.002 325)` | `oklch(0.18 0.007 325)` | see pairs below | – | – |
| card (surface) | `oklch(1 0 0)` | `oklch(0.222 0.008 325)` | see pairs below | – | – |
| popover (surface) | `oklch(1 0 0)` | `oklch(0.262 0.009 325)` | see pairs below | – | – |
| muted (surface) | `oklch(0.968 0.003 325)` | `oklch(0.262 0.009 325)` | see pairs below | – | – |
| secondary (surface) | `oklch(0.945 0.004 325)` | `oklch(0.31 0.01 325)` | see pairs below | – | – |
| accent (surface) | `oklch(0.965 0.014 340)` | `oklch(0.27 0.065 340)` | see pairs below | – | – |
| border (surface) | `oklch(0.9 0.006 325)` | `oklch(0.31 0.01 325)` | see pairs below | – | – |
| sidebar (surface) | `oklch(0.968 0.003 325)` | `oklch(0.15 0.006 325)` | see pairs below | – | – |

`border` is a decorative hairline (1.29:1 light, 1.43:1 dark on `background`). It fails 3:1 on purpose and must never be the only boundary of a control. Controls use `input`. This differs from stock shadcn, where the two are nearly the same.

**All measured pairs.** Text needs 4.5:1; controls, focus rings and graphics need 3:1.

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

**Against LinkedIn's page.** The trigger's outline (`input`) and focus ring can touch the host page. LinkedIn's colours are not ours and may change, so these use assumed values. The ring also has a 2 px inner gap in Luddy's `background`, so it stays visible on other colours.

| Token | Host colour (assumed) | Needs | Ratio | Result |
|---|---|---|---|---|
| input (light) | `#ffffff` | 3:1 | 3.98:1 | AA |
| ring (light) | `#ffffff` | 3:1 | 4.66:1 | AA |
| input (light) | `#f4f2ee` | 3:1 | 3.56:1 | AA |
| ring (light) | `#f4f2ee` | 3:1 | 4.16:1 | AA |
| input (dark) | `#1b1f23` | 3:1 | 4.17:1 | AA |
| ring (dark) | `#1b1f23` | 3:1 | 5.84:1 | AA |
| input (dark) | `#000000` | 3:1 | 5.28:1 | AA |
| ring (dark) | `#000000` | 3:1 | 7.40:1 | AA |

Theme rules that override stock shadcn:
- Focus is a solid `ring` outline. Remove shadcn's half-opacity ring.
- Hover uses `primary-hover` and `destructive-hover`, not an opacity change, so hover contrast is known.
- Inputs use `background` in both themes. Remove the translucent dark input fill.
- `destructive` buttons use `destructive-foreground`, not fixed white.
- `chart-1` to `chart-5` are reserved. The MVP has no charts.

### Verdict colours
Colour is the third signal, after the icon shape and the written label.

| Status | Label shown | Lucide icon | Token | Margin mark |
|---|---|---|---|---|
| Supported | "Supported" | `Check` | `verdict-supported` | Claim number |
| Disputed | "Disputed" | `X` | `verdict-disputed` | Claim number |
| Mixed | "Mixed evidence" | `Diff` | `verdict-mixed` | Claim number |
| Insufficient evidence | "Insufficient evidence" | `CircleQuestionMark` | `verdict-insufficient` | Claim number |
| No search source | "Not verified" | `CircleDashed` | `verdict-unverified` | Claim number |

## 3. Typography
- Family: Inter variable for all UI, with one family as the pairing rationale: hierarchy comes from size, weight and the margin column, which keeps the injected payload small. Tabular numerals (`tnum`) for claim numbers, counts and dates. Tracking -0.025em on display and -0.012em on titles. The system mono stack is used only for commands, endpoints and model names.
- Weights: 400, 500, 600.
- Loading: `font-display: swap`. Before activation the trigger uses the system fallback, so LinkedIn's page downloads no font. On first activation Inter is loaded from the extension package. `@font-face` inside a shadow root is not reliable, so the font is registered on the document under the private family name `Luddy Inter`; the in-page token output uses that name first. The architect verifies this against LinkedIn's content security policy. If it is blocked, the fallback stack is acceptable and nothing else changes.
- Scale (steps of about 1.2, rounded to whole pixels):

| Token | Size | Line height | Weight | Use |
|---|---|---|---|---|
| display | clamp(2rem, 1.659rem + 1.705vw, 2.75rem): 32 px at 320, 44 px from 1024 | 1.15 | 600 | Disclosure title only (2.75 times body) |
| 2xl | 30 px | 1.3 | 600 | Other onboarding step titles |
| xl | 24 px | 1.3 | 600 | Panel tab title, settings page title |
| lg | 20 px | 1.3 | 600 | Section titles |
| base | 16 px | 1.55 | 400 | Reading text: disclosure, drafts, claims, inputs |
| sm | 14 px | 1.4 | 400, 500 or 600 | Buttons, labels, help text, draft previews, **destination line**, text note, badges, source domain and date |
| xs | 12 px | 1.4 | 400 | Footer reminder "Luddy never posts for you" and step counts. Never the only copy of important information, and never the destination line, notes, sources or errors |

Reading columns are at most 36rem (576 px) wide, which is about 70–75 characters of 16 px Inter (estimated from average character width).

## 4. Spacing, grid, radius, elevation
- Space scale: 4 px base; steps used 0, 4, 8, 12, 16, 24, 32, 48, 64. 4–8 px inside a group, 12–16 px between groups in the card and panel, 24–32 px between panel sections, 48 px between sections on extension pages (32 px below 768).
- Grid:

| Surface | Width | Grid |
|---|---|---|
| In-page card, side panel | Container below 400 px | Margin column 24 px + 1 column; 16 px padding |
| In-page card, side panel | Container 400 px or more | Margin column 32 px + 1 column; 16 px padding |
| Extension pages | 320–767 | 4 columns, 16 px gutter, 16 px page margin; one stacked column |
| Extension pages | 768–1023 | 8 columns, 24 px gutter, 32 px margin |
| Extension pages | 1024 and up | 12 columns, 24 px gutter, content at most 1120 px: navigation 3 columns, content 7, 2 left free |

- Radius: base 6 px (`0.375rem`). 4 px for badges and checkboxes, 6 px for buttons, inputs and alerts, 10 px for the in-page card and dialogs, full for the trigger. Ledger rows have none.
- Elevation: level 0 for panel and page content, separated by hairlines; level 1 (`shadow.card`) for the in-page draft card only; level 2 (`shadow.overlay`) for the select menu and alert dialog. In dark mode a lighter surface does the work, because shadows barely show.
- Stacking: extension pages use the `z` tokens. In-page UI never competes for z-index; see §8.

## 5. Motion
- Durations/easings: `fast` 120 ms for hover and press; `normal` 200 ms for expand and enter; `slow` 300 ms for onboarding step changes. `out-expo` to enter, `standard` for the rest.
- Patterns: the card enters with opacity plus 4 px of vertical movement. Accordion rows switch height at once and fade their content in, because height is not animated. Verdict rows appear in place without staggering. Skeletons pulse opacity between 1 and 0.6 every 1.8 s.
- Only `transform` and `opacity` are animated. Motion never delays input.
- Reduced motion: no movement, no pulse, no smooth scrolling. Changes are instant, and loading is carried by its text.

## 6. Iconography & imagery
- Lucide only, 1.75 px stroke. 16 px beside text, 20 px for verdict icons. Decorative icons are `aria-hidden`; icon-only buttons have an accessible name.
- Do not use `Sparkles`, `Bot`, `WandSparkles` or any LinkedIn glyph.
- **Luddy mark**: a rounded mulberry square with an L and a raised footnote dot. Below is the full drawing on a 24 px grid; it reads at 16 px. Always place it beside the word "Luddy", except on the icon-only trigger, whose accessible name includes "Luddy".

```svg
<svg viewBox="0 0 24 24" aria-hidden="true">
  <rect width="24" height="24" rx="5" fill="var(--primary)"/>
  <path d="M8 5.5v12h7.5" fill="none" stroke="var(--primary-foreground)" stroke-width="2.75" stroke-linecap="square"/>
  <circle cx="16" cy="7" r="2" fill="var(--primary-foreground)"/>
</svg>
```
- No illustration, photography or avatars.

## 7. Component inventory (MVP)

Install: `pnpm dlx shadcn@latest init -b radix`, then `pnpm dlx shadcn@latest add button badge input textarea label field radio-group checkbox select tabs accordion alert alert-dialog skeleton`.

| shadcn component | Install | Variants (incl. custom cva) | Sizes | States covered | Status |
|---|---|---|---|---|---|
| Button | `add button` | default, outline, ghost, destructive, link | sm 32, default 36, lg 44, icon 32 | default, hover, focus-visible, active, disabled, loading | Specified |
| Badge | `add badge` | outline (custom: `active` for the selected provider) | One | default | Specified |
| Input | `add input` | default; custom `secret` for keys with a Show/Hide button | 36 | default, hover, focus-visible, disabled, error, filled | Specified |
| Textarea | `add textarea` | default; custom `draft` that grows from 96 to 240 px, then scrolls | – | default, focus-visible, disabled, error, busy | Specified |
| Label, Field | `add label field` | vertical, horizontal | – | default, invalid, disabled | Specified |
| RadioGroup | `add radio-group` | default; custom `choice` with title and description in one bordered label | – | unselected, hover, focus-visible, selected, disabled, error | Specified |
| Checkbox | `add checkbox` | default | 20 px box in a 24 px or larger target | unchecked, checked, focus-visible, disabled | Specified; only for FR-27 (Could) |
| Select | `add select` | default | 36 | closed, open, focus-visible, selected, disabled, error | Specified; extension pages and panel only |
| Tabs | `add tabs` | custom `underline`: 2 px `primary` rule under the selected tab plus weight 600 | 40 high | default, hover, focus-visible, selected | Specified |
| Accordion | `add accordion` | custom `ledger` with a two-line preview | – | collapsed, hover, focus-visible, expanded | Specified |
| Alert | `add alert` | info, warning, danger, success | – | default, with actions, dismissible | Specified |
| AlertDialog | `add alert-dialog` | default, destructive | max 448 px | opening, open, busy, error | Specified; extension pages only |
| Skeleton | `add skeleton` | text line | – | pulsing, static | Specified |

**Left out on purpose:** Toast/Sonner (results are shown inline where the action happened, so they do not time out), Tooltip (labels are visible), Popover, Dropdown Menu and Dialog (they rely on portals; see §8), Sidebar (five settings links do not need it), Card, Table, Chart, Command, Sheet.

### Component specs
Common rules: button labels start with a verb, use sentence case and have at most 5 words, usually 1–3. One exception: the consent button in OB1, which must state both age and agreement; buttons never truncate, they wrap to a new row; focus-visible is a 2 px solid `ring` outline with a 2 px offset; active darkens to the hover colour with no movement; disabled is 50% opacity with `aria-disabled` and nearby text giving the reason. Loading keeps the button's width and label, and sets `aria-busy`.

| Component | Purpose: use / do not use | Anatomy | Content rules | Accessibility and APG pattern | API |
|---|---|---|---|---|---|
| Button | Actions. One `default` variant per view. Not for navigation | icon?, label | Icon only if it adds meaning | Button | `variant`, `size`, `isLoading`, `onClick` |
| Badge | Short fact such as "Active". Not for verdicts | label | 1–3 words | Plain text | `variant` |
| Input | One-line values | label, help, control, error | Label above, help before control | Native input; `aria-describedby` for help and error | Controlled by React Hook Form |
| Textarea | Post text, drafts, samples | label, control, error | Placeholder is never the label | Native; `dir="auto"` | `value`, `onChange`, `isBusy` |
| Field, Label | Wraps every form control | label, description, control, error | "(optional)" written out | `aria-invalid`, `role="alert"` on submit error only | `data-invalid` |
| RadioGroup | One choice from 2–5 options that need a description or comparison, such as mode or provider | legend, items | Title and one-line description | Radio Group: arrows move and select, Tab enters and leaves | `value` may be empty, `onValueChange` |
| Checkbox | Choose several findings | box, label | Whole label is the target | Checkbox: Space | `checked`, `onCheckedChange` |
| Select | One choice from 5 or more short options that need no explanation, such as tone or language | trigger, list, option | Current value always visible | Listbox behaviour from Radix Select | `value`, `onValueChange` |
| Tabs | Draft / Research in the side panel | list, trigger, panel | One word | Tabs: arrows, Home, End; manual activation | `value`, `onValueChange` |
| Accordion | The three drafts. Not for hiding disclosures or sources | header button, preview, panel | Angle label, then two preview lines | Accordion: Enter or Space; header level set by prop | `type="single"`, `value` |
| Alert | Inline status, warning or error with a next step | icon, title, text, actions | What happened, then how to fix it | `role="status"`; `role="alert"` for errors | `variant`, `actions` |
| AlertDialog | Deletion and withdrawing consent only | title, text, cancel, action | Button names the thing deleted | Alert Dialog: focus trapped, starts on Cancel, Esc cancels | `open`, `onConfirm` |
| Skeleton | Placeholder with the shape of the result | line | Always beside loading text | `aria-hidden` | `lines` |

### Luddy compositions
Built from the parts above; no new primitives.

| Composition | Purpose | Anatomy and variants | States | Accessibility |
|---|---|---|---|---|
| `LuddyTrigger` | The one control Luddy adds before use (FR-1) | Mark + "Luddy"; `full` (28 px high) or `compact` (28×28 mark only) | default, hover, focus-visible, active, expanded, drafts kept | Native button; name "Luddy: open for this post" or "Luddy: open for this reply"; `aria-expanded`, `aria-controls` |
| `LuddyCard` | In-page frame around drafts (FR-28) | header (mark, name, target, Close), destination line, body, footer | ready, loading, drafts, partial context, target needed, error, cancelled, inserted | Region named "Luddy drafts"; not a modal |
| `DestinationLine` | Where text goes, always before sending (FR-20). Always names provider and model | icon, sentence at `sm`, Change. Variants: `cloud` (`Cloud`), `cloud-search` (cloud plus its own search), `cloud-tavily` (two outside services), `device` (`Laptop`), `device-tavily` (`Laptop` and `Cloud`), `none` (`CircleDashed`). Copy for all 13 setups: `docs/design/ux-spec.md` §6.3 | known, cannot confirm (treated as cloud), not set up, updated | Text carries the meaning; icons are `aria-hidden`; a change is announced politely |
| `DraftLedger` | Three labelled drafts (FR-4) | Accordion `ledger` + Textarea `draft` + `FillInNotice` + actions | loading, ready, edited, adjusting, has fill-in, confirm insert, confirm replace, insert failed, copied | See `docs/design/accessibility.md` §3 |
| `FillInNotice` | Points to an unfilled personal detail (FR-5) | warning text, button that selects the gap in the draft | shown, blocking confirm, resolved | Linked with `aria-describedby` |
| `VerdictEntry` | One claim with its status and sources (FR-12, FR-13, FR-15) | margin number; status icon + label; quoted claim; reason; `SourceList` or suggested query | checking, supported, disputed, mixed, insufficient, not verified, failed | List item; heading contains claim number and status |
| `SourceList` | Sources beside the claim | ordered links with domain and date | with date, "date not shown", none | Links announce "opens in new tab" |
| `SourceText` | Shows or collects the text Luddy will use | excerpt, or paste fields; Change; text note (`docs/design/ux-spec.md` §6.4), shown for selected and pasted text | from page, from selection, pasted, empty, visible text only, too long | Labelled fields |
| `StepHeader` | Onboarding progress | "Step 2 of 4", title | current | Text in the page heading group; no progress colour alone |
| `SettingsNav` | Five settings links | nav list; stacked list below 1024 px | default, hover, focus-visible, current | `nav` with `aria-current="page"` |
| `DataRow` | One stored item with Delete (FR-25) | name, value, reason, Delete | stored, empty, deleting, deleted, failed | Delete button names the item |
| `CommandBlock` | Ollama fix to copy (FR-21) | mono text, Copy | default, copied | Text is selectable; wraps instead of scrolling |

## 8. Patterns
**In-page isolation (host page not controlled by Luddy)**
- Each Luddy element is a custom host element with a closed shadow root. The host starts from `all: initial`, sets its own font, colour, direction and `color-scheme`, and uses `contain: layout style` and `isolation: isolate`. No Luddy style is added to LinkedIn's document, apart from registering the bundled font. No LinkedIn class, variable or icon is used.
- Tailwind v4 emits `:root` variables and `@property` rules. Variables must be output on `:host`, and `@property` initial values need explicit fallbacks, because those rules do not apply inside a shadow root.
- **No portals or floating layers in-page.** Menus and dialogs would escape the shadow root or be clipped by LinkedIn's containers. Choices such as tone and "replace or add" open inline inside the card.
- **Stacking.** The card sits in the normal document flow directly after the composer, or after the post's own content if no composer is open. It has z-index 0 in its own context, so LinkedIn's header, menus and dialogs stay above it. It never overlays LinkedIn content or advertisements.
- **Placement of the trigger.** Use free space in or directly beside the composer. The trigger must not resize visible content: insert it while the post is off-screen, or position it inside space that is already empty. If neither works, show no control; the side panel remains available. If a post's comment box is open, its control moves there, so a post and its comment box never show two.
- **Opening the card** pushes later content down. That follows a user action and only affects content below.
- **Theme.** On activation Luddy samples the computed background of the container it sits in. Luminance below 0.18 gives dark, otherwise light. If it is transparent or unreadable, use the operating system setting. It re-checks each time the card opens. Luddy always paints an opaque surface, so contrast comes from Luddy's own tokens.
- **Identity.** The mark and the word "Luddy" appear in every card. Luddy's text never claims that LinkedIn provides or approves it.
- **Keyboard and events.** Key events typed inside Luddy do not reach LinkedIn's shortcuts. Luddy adds no global listeners to LinkedIn's page.

**Forms.** One column, labels above, help before the field, "(optional)" where true. Validate on blur, then on change once an error is showing. Submit errors move focus to the first invalid field. Connection tests run only when the user chooses "Test connection".

**Lists.** Ledgers with hairlines. No tables: every list must work at 320 px.

**Empty states.** One sentence saying what will appear, one saying how, and one action. No illustration.

**Error states.** Inline, in the place where the result would have been. Title says what happened, text says how to fix it, one primary action. Drafts and pasted text are kept.

**Navigation.** The side panel has two tabs and a Settings button that opens an extension page in a browser tab. Settings has five links.

**Dialogs.** Only for deletion and for withdrawing consent, only on extension pages.

**Toasts.** N/A — results are inline status text beside the action, announced by a live region.

## 9. Governance
- Change process: change proposal for breaking visual changes; changelog below. `design/tokens.json` is the only place where values change. No Figma file exists.
- Contrast: a CI check recomputes every pair in §2, including the tinted alert and assumed host-page pairs, from `design/tokens.json` and fails below AA (proposed for the specification stage).
- Visual regression: Playwright screenshots in light and dark. Extension pages at 320/768/1024/1440; side panel at 320 and 400; in-page card in fixture containers of 288, 400 and 560 px, with fixture viewports of 1024 and 1440.

## Changelog
| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-12-23 | Initial system |
| 0.1.1 | 2026-12-23 | Gate review 1: destination line covers all setups and uses `sm`; text note added to `SourceText`; more contrast pairs; label, Select and RadioGroup rules corrected |
