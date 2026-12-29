# Design System — {{Product name}}

Follows `standards/design-system.md`. Tokens: `design/tokens.json` (DTCG format, source of truth).

| Field | Value |
|---|---|
| Owner | {{name}} |
| Version | {{0.1.0}} |
| Themes | {{light / dark / brand}} |
| Token build | {{e.g. script: tokens.json → :root/.dark in app/globals.css}} |
| Component base | shadcn/ui (Radix + Tailwind v4) — `components.json` style: {{style}}, baseColor: {{baseColor}} |
| Font | Inter variable (SIL OFL 1.1), self-hosted{{; mono: JetBrains Mono / none}} |
| Icons | Lucide (ISC) |

## Third-party assets & licences
| Asset | Source | Licence | Commercial use |
|---|---|---|---|
| shadcn/ui | ui.shadcn.com | MIT | Yes |
| Inter | rsms.me/inter | SIL OFL 1.1 | Yes |
| Lucide | lucide.dev | ISC | Yes |
| {{other asset or "none"}} | {{…}} | {{…}} | {{…}} |

## 1. Direction
- Style direction: {{specific direction, e.g. "Swiss/International with editorial type"}}
- Brand attributes: {{adjective 1}}, {{adjective 2}}, {{adjective 3}}
- Anti-goals: {{what it must not look like}}

| Reference | What we borrow |
|---|---|
| {{product/screen}} | {{type scale, density, motion…}} |

## 2. Color
### Primitives
{{Palette ramps (e.g. neutral 0–1000, accent 50–950) — see tokens.json.}}

### Semantic roles & contrast
| Token | Light value | Dark value | On / against | Contrast (L / D) | Passes |
|---|---|---|---|---|---|
| foreground | {{oklch}} | {{oklch}} | background | {{x:1 / y:1}} | {{AA}} |
| muted-foreground | {{…}} | {{…}} | background and muted | {{…}} | {{AA}} |
| primary-foreground | {{…}} | {{…}} | primary | {{…}} | {{AA}} |
| card-foreground | {{…}} | {{…}} | card | {{…}} | {{AA}} |
| destructive | {{…}} | {{…}} | background (UI, 3:1; text 4.5:1) | {{…}} | {{AA}} |
| ring | {{…}} | {{…}} | background (3:1) | {{…}} | {{AA}} |
| border / input | {{…}} | {{…}} | background (3:1 for input boundaries) | {{…}} | {{AA}} |

## 3. Typography
- Family: Inter variable for all UI{{; display tweaks e.g. tracking -0.02em, OpenType cv11/ss01, tabular nums for data}}
- Scale (ratio {{1.25}}): {{display-xl … caption with sizes/line-heights}}

## 4. Spacing, grid, radius, elevation
- Space scale: {{4px base}}
- Grid: {{columns/gutters per breakpoint}}
- Radius: {{none/sm/md/lg/full and where each is used}}
- Elevation: {{levels 0–4 and their use}}

## 5. Motion
- Durations/easings: {{tokens}}
- Patterns: {{enter/exit, page transitions, feedback}}
- Reduced motion: {{behaviour}}

## 6. Iconography & imagery
{{Icon set, size grid, stroke; illustration/photo style.}}

## 7. Component inventory (MVP)

| shadcn component | Install | Variants (incl. custom cva) | Sizes | States covered | Status |
|---|---|---|---|---|---|
| Button | `add button` | default, secondary, outline, ghost, destructive, link{{, custom}} | sm, default, lg, icon | default, hover, focus-visible, active, disabled, loading | {{Specified}} |
| {{Form / Input / Table / Dialog / Sidebar / Command / Sonner / Skeleton …}} | `add {{name}}` | {{…}} | {{…}} | {{…}} | {{Specified / Built / Tested}} |

## 8. Patterns
{{Forms, tables/lists, empty states, error states, navigation, dialogs, toasts.}}

## 9. Governance
- Change process: change proposal for breaking visual changes; changelog below.
- Visual regression: {{tool}} at 320/768/1024/1440.

## Changelog
| Version | Date | Change |
|---|---|---|
| 0.1.0 | {{date}} | Initial system |
