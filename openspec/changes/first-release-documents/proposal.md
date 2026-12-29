# Change Proposal — first-release-documents

| Field  | Value                                       |
| ------ | ------------------------------------------- |
| Author | The conductor, an AI, for the project owner |
| Date   | 2026-12-29                                  |
| Type   | design change, tech change                  |
| Status | Proposed                                    |

## 1. Why

Some approved documents no longer describe what the owner has decided and what the first release does. One of them makes a wrong statement about security. The first release also asks for a permission that it never uses, and the store asks for the narrowest permissions.

The owner has already decided each point in substance. This proposal exists because approved documents change only through an approved proposal. The parts that nobody has read yet are the new words for the documents.

## 2. What changes

| #   | Document                                                                                            | Before                                                               | After                                                                                                                                                                    | Decided                          |
| --- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| 1   | `docs/design/design-system.md` §6                                                                   | The mark is an L with a raised dot                                   | "Note in the corner", drawn on a grid of 16 as in `src/shared/ui/luddy-mark-shape.ts`                                                                                    | Owner, 2026-12-29                |
| 2   | `docs/design/ux-spec.md`, OB1                                                                       | One consent text, which speaks of reading posts                      | That text for builds with in-page mode, and the text of `src/shared/i18n/en/onboarding.ts` for the first release                                                         | Owner, 2026-12-25                |
| 3   | `docs/design/ux-spec.md` (private pages); `specs/requirements.md`, AC-024b and AC-024c              | "Luddy is off on LinkedIn messages."                                 | "Luddy is off on LinkedIn pages with private messages."                                                                                                                  | Owner, 2026-12-29                |
| 4   | `docs/architecture/architecture.md` §7.1 rule 1                                                     | "on a supported path"                                                | Every path except the private ones: `messaging`, `inbox`, `mynetwork`, `custom-invite` and `sales/chat`                                                                  | Owner, 2026-12-25 and 2026-12-29 |
| 5   | `docs/architecture/architecture.md`, risk table                                                     | "Page scripts cannot read the shadow root."                          | A page can find out the text of the card with `window.find()`, write into it with `document.execCommand`, and cover it. This blocks every release with in-page mode (H1) | Correction of a wrong statement  |
| 6   | `docs/architecture/adr/`, ADR-0006                                                                  | Takes a summary written by the searching model for words of the page | Says that such evidence is a summary by the model, and that the verdict names it as one                                                                                  | Owner, 2026-12-29                |
| 7   | `specs/requirements.md`, NR-108; ADR-0004; `architecture.md` (permissions); `specs/tasks.md`, T-006 | Four permissions in every build                                      | `storage`, `sidePanel` and `contextMenus` in every build; `scripting` only in builds with in-page mode                                                                   | Owner, 2026-12-29                |

Only point 7 changes the product. Behaviour before: the first release asks for `scripting` and never uses it. After: it does not ask. `wxt.config.ts` and the manifest check get one list per kind of build. The code that would inject `card.js` leaves the worker of the first release (QA finding D-006).

## 3. Impact

| Area                 | Affected? | Details                                                                                                        |
| -------------------- | --------- | -------------------------------------------------------------------------------------------------------------- |
| PRD / product scope  | no        |                                                                                                                |
| UX / design system   | yes       | Points 1 to 3. No screen changes; the code already does this                                                   |
| Architecture / ADRs  | yes       | Points 4 to 7                                                                                                  |
| Requirements / specs | yes       | NR-108, AC-024b, AC-024c, T-006                                                                                |
| Data / migrations    | no        |                                                                                                                |
| Security / privacy   | yes       | One permission less. A wrong statement about the shadow root is corrected; the threat model must agree with it |
| Standards            | no        |                                                                                                                |

## 4. Route

Re-enter the workflow at: **design**

Reason: `design-system.md` and `ux-spec.md` belong to the design stage, which is the earliest one touched. The later stages then have to pass their gates again.

## 5. Acceptance criteria

```gherkin
Scenario: the first release asks for no permission that it does not use
  Given the production package of the first release
  When its manifest is read
  Then its permissions are exactly "storage", "sidePanel" and "contextMenus"
  And its worker holds no call of chrome.scripting

Scenario: a build with in-page mode keeps what it needs
  Given a build with in-page mode
  When its manifest is read
  Then its permissions are exactly "storage", "sidePanel", "contextMenus" and "scripting"

Scenario: the documents say what the product does
  Given the documents named in section 2
  When they are compared with the code
  Then none of the statements in the column "Before" is left as a description of the first release
```

## 6. Tasks (draft)

- [ ] Change the documents of points 1 to 6, with the threat model where point 5 touches it.
- [ ] Change NR-108, ADR-0004, `architecture.md` and T-006.
- [ ] Test first: one manifest snapshot per kind of build; no `chrome.scripting` in the worker of the first release.
- [ ] Change `wxt.config.ts`, `scripts/check-manifest.mjs`, `scripts/manifest.snapshot.json` and the worker.
- [ ] Remove the line about `scripting` for the first release from `docs/release/store-listing.md`.
- [ ] Run every suite on both kinds of build.

## 7. Risks & rollback

- A later release with in-page mode has to ask for `scripting`. Before such a release, check how Chrome treats a new permission in an update.
- The change is small and has no stored data. To roll back, revert its commits.

## 8. Decision

| Approver      | Decision | Date |
| ------------- | -------- | ---- |
| Project owner | open     |      |
