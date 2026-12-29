# Design System Standard

Every app has a design system (DS), however small. It is defined in the **design** stage (`docs/design/design-system.md` + `design/tokens.json`) and is the only source of visual decisions during implementation.

## 0. Default stack — shadcn/ui + Inter

Unless `docs/idea.md` names another stack or brand system, every app uses:

| Layer | Default | Licence | Notes |
|---|---|---|---|
| Components | [shadcn/ui](https://ui.shadcn.com) | MIT | Source copied into the repo (`components/ui/*`), so it can be owned and customised |
| Primitives | Radix UI | MIT | Accessible behaviour (focus, keyboard, ARIA) — do not re-implement |
| Styling | Tailwind CSS v4 | MIT | Theme via CSS variables + `@theme inline` |
| Font | **Inter** (variable) | SIL OFL 1.1 | Free for commercial use; self-host (`next/font/google` downloads at build time, or `@fontsource-variable/inter`) |
| Mono font (optional) | JetBrains Mono / Geist Mono | SIL OFL 1.1 | Code, IDs, numbers in tables |
| Icons | Lucide (`lucide-react`) | ISC | One set only |
| Toasts / charts | Sonner / Recharts (shadcn `chart`) | MIT | Use shadcn wrappers |

Licence rule: only fonts, icons, illustrations and UI kits with open licences that allow commercial use (MIT, Apache-2.0, ISC, BSD, OFL, CC0). Record each third-party asset and its licence in `docs/design/design-system.md`.

### Setup (record exact commands in `specs/constitution.md`)

```bash
pnpm dlx shadcn@latest init            # creates components.json; Tailwind v4, CSS variables on
pnpm dlx shadcn@latest add button input label form card dialog dropdown-menu table sonner skeleton
```

- `components.json`: `tailwind.cssVariables: true`, `tailwind.baseColor` chosen in the design stage (e.g. `neutral`, `zinc`, `stone`); style and baseColor cannot change after init.
- Inter is wired as the sans font, for example:

```tsx
// app/layout.tsx
import { Inter } from "next/font/google";
const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-inter", display: "swap" });
// <html lang="…" className={inter.variable}> … <body className="font-sans antialiased">
```

```css
/* app/globals.css */
@theme inline { --font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif; }
```

### Theme variables (source: shadcn/ui theming docs)

Colours are **OKLCH** values in `:root` (light) and `.dark`, mapped to Tailwind with `@theme inline` (`--color-primary: var(--primary)` …). The full set every theme MUST define:

`background, foreground, card, card-foreground, popover, popover-foreground, primary, primary-foreground, secondary, secondary-foreground, muted, muted-foreground, accent, accent-foreground, destructive, border, input, ring, chart-1…chart-5, sidebar, sidebar-foreground, sidebar-primary, sidebar-primary-foreground, sidebar-accent, sidebar-accent-foreground, sidebar-border, sidebar-ring` and `radius` (`:root` only).

These are the **semantic tier** of our tokens: `design/tokens.json` → `shadcn.light` / `shadcn.dark` generate them (see §2).

### Using shadcn professionally

- Customise, don't ship the stock look: choose a primary hue, chart palette, radius and density that express the brand attributes. The untouched neutral theme is a starting point, not a design.
- Components use semantic utilities only (`bg-background`, `text-muted-foreground`, `border-border`, `ring-ring`) — never raw colours or arbitrary values that bypass tokens.
- Add variants through `cva` in the component file (e.g. `Button` `variant="success"`), documented in the DS inventory; don't fork components per feature.
- Prefer the shadcn building blocks for SaaS/AI patterns: `Sidebar`, `Command` (⌘K), `Data Table` (TanStack Table), `Form` (react-hook-form + Zod), `Sheet`, `Tabs`, `Chart`, `Sonner`, `Skeleton`.
- Keep the generated `data-slot` attributes; they are used for styling hooks and tests.

## 1. Direction before pixels

The design stage MUST pick and record:

- **Style direction** — a specific one (e.g. editorial, Swiss/International, neo-brutalist, dark luxury, bento, retro-futurist). "Clean and modern" is not a direction.
- **3–5 reference products/screens** and what is borrowed from each.
- **Brand attributes** — 3 adjectives that guide trade-offs (e.g. "calm, precise, trustworthy").
- **Anti-goals** — what the product must not look like.

Banned defaults: unmodified library themes passed off as final, centred-hero-with-gradient-blob, uniform card grids with no hierarchy, gray-on-white with one decorative accent, identical radius/shadow/spacing everywhere.

## 2. Tokens

Tokens are stored in `design/tokens.json` using the [W3C Design Tokens (DTCG)](https://www.designtokens.org/) format (`$value`, `$type`, `$description`) and compiled to platform outputs (CSS custom properties, Tailwind theme, iOS/Android) by a build step (e.g. Style Dictionary).

### Three tiers

| Tier | Purpose | Example | Used by |
|---|---|---|---|
| **Primitive** | Raw palette/scale. Never used directly in components. | `color.blue.600` | semantic tokens only |
| **Semantic** | Meaning/role. Themes swap here. With the default stack these are the shadcn variables (`shadcn.light.primary` → `--primary`). | `primary`, `muted-foreground`, `destructive`, `ring` | components |
| **Component** (optional) | Component-specific overrides. | `button.primary.bg` | that component |

### Required token groups

- `color` — text, surface (base/raised/overlay/sunken), border, accent, feedback (success/warning/danger/info), focus ring; **light and dark** if dark mode is in scope.
- `font` — families (max 2), weights, a modular type scale (e.g. ratio 1.25) using fluid `clamp()` for display sizes, line heights, letter spacing.
- `space` — 4px base scale (`0, 1=4, 2=8, 3=12, 4=16, 6=24, 8=32, 12=48, 16=64…`), plus section spacing.
- `radius`, `shadow`/`elevation` (≤ 5 levels, each with intended use), `border.width`.
- `motion` — durations (`fast 150ms`, `normal 250ms`, `slow 400ms`), easings (`ease-out-expo` etc.).
- `breakpoint` — e.g. `sm 640, md 768, lg 1024, xl 1280, 2xl 1536`.
- `z` — layering scale (base, dropdown, sticky, overlay, modal, toast).

### Token rules

- MUST NOT hardcode colours, font sizes, spacing, radii or shadows in components; reference semantic tokens.
- Semantic colour pairs (text on surface) MUST meet contrast targets in [accessibility.md](accessibility.md); record measured ratios in the DS doc.
- Names describe role, not value: `color.text.muted`, never `color.gray-500-text`.
- Adding a token requires a reason; prefer reusing an existing one.

## 3. Typography

- Default: **Inter** variable for all UI (enable `cv11`/`ss01` features or tabular numbers `tnum` for data where useful); optional OFL mono. Another pairing needs a reason in the DS doc.
- Max **two families**. Record the pairing rationale.
- Body text ≥ 16px equivalent; line length 45–75 characters; line height 1.4–1.6 for body.
- Hierarchy through scale contrast (display ≥ 2.5× body), weight and spacing, not colour alone.
- `font-display: swap`; preload only the critical weight; subset where possible.

## 4. Layout & spacing

- Define a grid (e.g. 4/8/12 columns by breakpoint, gutters from `space`).
- Spacing rhythm is intentional: tighter within groups, looser between groups (proximity = relationship).
- Mobile-first; test widths 320, 375, 768, 1024, 1440, 1920. No horizontal overflow.

## 5. Components

Each component in the DS inventory MUST document:

| Field | Content |
|---|---|
| Purpose | When to use / when not to use |
| Anatomy | Named parts |
| Variants | e.g. primary / secondary / ghost / danger |
| Sizes | e.g. sm / md / lg with token values |
| **States** | default, hover, focus-visible, active, disabled, loading, error, empty, selected (as applicable) |
| Content rules | Label length, truncation, icon usage |
| Accessibility | Role, keyboard interaction, ARIA, focus management |
| API | Props/slots, controlled vs uncontrolled, events |

Rules:

- Build on shadcn/ui (Radix primitives) by default — or another accessible headless base if the stack is not React — instead of re-implementing keyboard/focus logic.
- Compose; don't fork. New variants are added to the DS, not copied into features.
- Every interactive component has a designed `:focus-visible` style (≥ 2px, ≥ 3:1 contrast against adjacent colours).
- Every data view has designed **loading, empty, error and partial** states.

## 6. Motion

- Motion clarifies cause/effect and spatial relationships; it never blocks input.
- Animate only `transform`, `opacity` (and sparingly `filter`, `clip-path`).
- Respect `prefers-reduced-motion`: replace movement with fades or no animation.
- Durations from motion tokens; no animation > 500ms for UI feedback.

## 7. Iconography & imagery

- One icon set, consistent stroke/weight and grid (e.g. 24px, 1.5px stroke).
- Decorative icons `aria-hidden`; meaningful icons have an accessible name.
- Images: explicit width/height, modern formats (AVIF/WebP) with fallback, lazy below the fold.

## 8. Content & voice

- Sentence case for UI labels. Buttons are verbs ("Save invoice", not "OK").
- Error messages: what happened + how to fix, no blame.
- Date, number and currency formatting via locale-aware APIs.

## 9. Theming

- Themes (light/dark/brand) swap **semantic** tokens only.
- If both light and dark exist, both MUST be designed intentionally and tested (contrast, elevation, imagery).

## 10. Governance

- The DS doc lists owners, versioning (semver for the component package if shared), and a changelog.
- Visual regression snapshots for core components and key screens at 320 / 768 / 1024 / 1440.
- A DS change that affects existing screens goes through a change proposal.
- If Figma (or another design tool) is used, its variables/styles mirror `design/tokens.json`; the JSON file is the source of truth for code.

## 11. Design review checklist (design gate)

- [ ] Direction, references, brand attributes and anti-goals recorded.
- [ ] `design/tokens.json` valid, three tiers, light/dark as scoped.
- [ ] Contrast ratios measured for all semantic text/surface pairs.
- [ ] Type scale, spacing scale and grid defined.
- [ ] Component inventory with all states for MVP components.
- [ ] Screen inventory covers every PRD user journey including empty/error/loading.
- [ ] Responsive behaviour defined for each key screen.
- [ ] Motion and reduced-motion behaviour defined.
