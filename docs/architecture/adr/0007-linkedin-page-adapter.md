# ADR-0007: LinkedIn page adapter and in-page interface

| Field | Value |
|---|---|
| Status | Proposed. Becomes Accepted when the architecture gate passes |
| Date | 2026-12-23 |
| Deciders | Architect role (autopilot). The project owner may overrule |

Labels such as [L1] and [D8] refer to `docs/architecture/architecture.md` §13.

## Context
LinkedIn changes its markup without notice, and Luddy may not visit it during development. The adapter must find posts, replies and composers, insert text without posting it, and fail safely (FR-1 to FR-3, FR-7, FR-24, FR-28, NFR-12). Before a click, it must use at most 60 KB and cause no visible shift (NFR-1).

## Options considered
| Option | Pros | Cons |
|---|---|---|
| **A. One adapter with ordered semantic signals, bundled in the package** | One place to repair; works with tests; store rules are met | A fix needs a store release |
| B. Selectors downloaded from a server | Quick fixes | Needs a server and network contact without user action; close to remote logic |
| C. LinkedIn's internal web endpoints | Structured data | Not allowed (PRD non-goals); high account risk |
| D. Side panel only | No markup dependency; lower risk | Loses in-page help, a core part of the product |

## Decision
We will use option A, and keep the side panel complete so that D is always available to the user.

- **Interface:** `classifyPage`, `findPosts`, `readPost`, `findComposer`, `insert`. Nothing outside the adapter's folder contains a LinkedIn selector.
- **Signals, in order:** ARIA roles and labels, `contenteditable` and form semantics, stable-looking `data-` attributes, then document structure. Generated class names are not used. A post needs two agreeing signals. Otherwise there is no control, and the side panel is offered.
- **Observation:** one `MutationObserver` with batched work in idle time, and an `IntersectionObserver` so that only posts near the screen are handled. No scroll or key listeners on the page.
- **Reading** happens only after a trusted click, only for that post, and only for comments already loaded. Names and profile links from page details become roles. Message windows are never read.
- **Insertion:** focus the matched composer and use `document.execCommand('insertText')`, which keeps the editor's own undo. Existing text needs a choice first (FR-28). Then the text is compared with what was asked. If it differs or the composer is unclear, the draft stays in the card with "Copy". Luddy opens no composer and presses no button.
- **Interface parts:** the trigger is plain TypeScript, positioned so that it moves nothing. After a click it draws the card's frame at once, and the worker injects React. The shadow root is closed. Menus and dialogs stay inside it. Key events from the card do not bubble to LinkedIn.
- **Styles:** CSS and the Inter font travel inside the injected scripts. The token build adds default values for Tailwind's `--tw-*` variables, because `@property` has no effect in a shadow root and shadows disappeared without them [L6].
- **Fixtures** live in `tests/fixtures/linkedin/v1`. A markup change adds `v2`, and both must pass until `v1` is retired.

## Consequences
- Positive: repairs stay in one folder. Uncertainty leads to no control, never to the wrong target.
- Negative / trade-offs: `execCommand` is deprecated, although it works in both tested versions on plain editors [L2]. LinkedIn's real editor is untested. The page can notice that Luddy is present; Luddy does not hide it, by policy.
- Follow-ups: C1 in architecture §10. The project owner captures real pages by hand after deciding on R1, and in-page mode stays out of release builds until then. The PRD's five-working-day repair target starts from the first user report, since there is no telemetry.
