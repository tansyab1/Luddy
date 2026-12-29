# Luddy logo proposal

Status: direction A was chosen by the project owner on 2026-12-29. `public/icon` holds its icons, and `src/shared/ui/luddy-mark-shape.ts` its drawing for the app.
Start with `overview.png`, which shows all three directions.

## Recommendation: A, "Note in the corner"

A heavy L is the page margin. The piece set apart in its corner is Luddy's note, and its one square corner points back at the page like the tail of a comment.

- **Thoughtful, credible, unobtrusive:** it turns the design system's "annotated margin" into one shape, and the note stays smaller than the page.
- **Continuity:** it keeps the L, the raised note and the mulberry tile of the present stopgap mark, and gives the dot a meaning.
- **Small sizes:** every part sits on a 16-unit grid (stem 3, gap 1, note 6), so its straight edges land on whole pixels at 16, 32, 48 and 128 px.

Risk: some people may first read "Lo" or "LP". Showing the name beside the mark, as the design system already requires, reduces this.

## Other directions (`directions/`)

- **B, "Quoted d":** the two d's of the name become an opening quotation mark. It makes the most distinctive word, but the d's are harder to read and the icon alone is an ordinary quotation mark.
- **C, "On its source":** a comment locks into the evidence below it, and the gap draws a tick. It says "checked" best, but the tick is lost at 16 px and may promise a verdict that Luddy does not always give.

## Files

| File | Use |
|---|---|
| `luddy-mark.svg`, `luddy-lockup.svg` | Light backgrounds |
| `luddy-mark-dark.svg`, `luddy-lockup-dark.svg` | Dark backgrounds |
| `luddy-mark-mono-black.svg`, `luddy-mark-mono-white.svg`, and the same for `luddy-lockup` | One colour; the glyph is a real hole |
| `luddy-glyph.svg`, `luddy-wordmark.svg` | The parts alone, light backgrounds |
| `icon/16.png`, `32`, `48`, `128` | Browser icons, transparent corners |

**16 px:** no separate drawing is needed. The 1 px gap stays open, and the square corner of the note stays visible.

**In use:** keep at least one stem width (3/16 of the tile) clear around the mark. Do not go below 16 px for the mark or 20 px tile height for the lockup (the lockup minimum is a judgement, not a test).

## Colours (from `design/tokens.json`)

| | Tile | Glyph | Word | Glyph on tile |
|---|---|---|---|---|
| Light | mulberry 700 `#74295f` | neutral 0 `#ffffff` | neutral 950 `#131113` | 9.44:1 |
| Dark | mulberry 300 `#e4a3ce` | neutral 1000 `#0c0a0d` | neutral 50 `#f5f4f5` | 9.79:1 |

The browser icons use the light version everywhere, because Chrome takes one icon set. On a dark toolbar (sampled as `#35363a`) the tile is faint, at 1.28:1, but the white glyph stands out at 12.07:1.

## Font licence

The word is set in Inter, weight 650, tracking -2.5%, and converted to outlines. Inter is under the SIL Open Font License 1.1, which allows use in logos. No font is embedded. The symbols are original geometry.

## Assumptions

- The name is written "Luddy", and the mark keeps the rounded tile that the design system describes.
- The present mark is a stopgap, so its drawing may change; mulberry may not.
- The audience is the brief's: professionals commenting on desktop.

## Not checked

- Trademarks and similar logos. No clearance search was done; get a professional one before registering or relying on the mark.
- Reactions of real users, print, and CMYK or Pantone values.
- The icon inside a real Chrome toolbar; light and dark toolbars were simulated.

`docs/design/design-system.md` §6 still shows the old mark. It is an approved document and changes only with an approved change proposal.
