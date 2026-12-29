# Security evidence: OWASP ASVS 5.0.0, Level 2

- Requirement: NR-005 (NFR-5). Task: T-078. Date: 2026-12-24.
- Which chapters apply comes from threat model §6. The items of each chapter are the security requirements (SR) that the threat model names for it.
- This is a table by chapter, as the task asks. It is not a check of each numbered ASVS requirement: threat model §6 leaves that to the QA stage.
- "Evidence" names tests that exist. Their last results are in `docs/reports/implementation-report.md` §2.

## Chapters

| Chapter | Applies | What Luddy does | Evidence |
|---|---|---|---|
| V1 Encoding and Sanitization | Yes | Answers of an AI are checked against a schema and shown as text. No HTML sink (SR-11, SR-15). Web addresses are removed from drafts. Characters that nobody sees are removed on every way in and out, except joiners after letters of scripts that need them for spelling, and in emoji: see Limits. That a draft copies no writing sample is checked too, but this is no defence against injection: see Limits | `src/features/drafting/domain/drafts.test.ts`, `src/features/drafting/domain/web-addresses.test.ts`, `src/shared/lib/visible-text.test.ts`, `tests/lint/rules.test.ts`, `tests/injection/drafting.test.tsx`, `tests/injection/research.test.tsx` |
| V2 Validation and Business Logic | Yes | Strict message schemas with length limits; a verdict needs a source; one job at a time and a limit on requests of a page (SR-3, SR-13, SR-21) | `src/shared/messaging/contracts.test.ts`, `src/shared/messaging/page-rate.test.ts`, `src/features/research/domain/verdict.test.ts`, `src/features/drafting/application/draft-jobs.test.ts` |
| V3 Web Frontend Security | Partly | CSP; no code from a text, no remote script, no source map; sender checks (SR-1, SR-14, SR-15). Cookies, HSTS and CORS headers: N/A, no web server | `scripts/check-manifest.test.ts`, `tests/e2e/bundle.production.spec.ts`, `src/shared/messaging/gate.test.ts`, `tests/e2e/hostile-page.spec.ts` |
| V4 API and Web Service | Partly | As a client: one destination, no redirect, limits of time and size (SR-9, SR-21). Serving: N/A, no HTTP API | `src/shared/net/guarded-fetch.test.ts`, `tests/e2e/security-core.spec.ts` |
| V5 File Handling | Partly | No uploads: N/A. One file is written, the usage summary of T-084, and only after the user chooses "Save file". It holds counts and no post, draft or name. The page makes it itself, without the permission `downloads` and without the network | `src/features/usage/ui/usage-summary.test.tsx`, `tests/e2e/summary.spec.ts` |
| V6 Authentication | N/A | No Luddy accounts or passwords | |
| V7 Session Management | N/A | No server sessions | |
| V8 Authorization | Yes | The gate in the worker: sender, consent and mode (SR-1, SR-7, SR-26) | `src/shared/messaging/gate.test.ts`, `tests/wiring/messages.test.ts`, `tests/e2e/security-core.spec.ts` |
| V9 Self-contained Tokens | N/A | Luddy issues and checks no tokens | |
| V10 OAuth and OIDC | N/A | Not used | |
| V11 Cryptography | Yes | Web Crypto only: AES-GCM 256, a new IV for each write, a key that cannot be taken out. A record that was changed is refused (SR-17) | `src/shared/storage/vault.test.ts`, `src/shared/storage/vault-trial.test.ts`, `tests/e2e/security-core.spec.ts`, `tests/e2e/markers.spec.ts` |
| V12 Secure Communication | Yes | HTTPS, or HTTP to this computer only (SR-9, SR-16) | `src/shared/net/address-rules.test.ts`, `src/features/providers/domain/addresses.test.ts`, `src/shared/net/guarded-fetch.test.ts` |
| V13 Configuration | Yes | The manifest equals the approved snapshot; the build settings are checked; secret scan and audit of dependencies in CI (SR-8, SR-23). No release package without the owner's decisions in `release/policy.json`; a build for a channel asks for them too (SR-24). A package is built from one commit that is taken out of git and compared with it, with exactly the packages of the lockfile and a fixed list of variables. The list of decisions is empty, so no package can be made | `scripts/check-manifest.test.ts`, `scripts/check-release.test.ts`, `scripts/package-release.test.ts`, `src/shared/config/build-settings.test.ts`, `scripts/ci-workflow.test.ts`, `.github/workflows/ci.yml` |
| V14 Data Protection | Yes | Keys and voice only encrypted on disk and in no message to a page; content in memory only; each item and everything can be deleted; no names from page details in a request (SR-2, SR-6, SR-18, SR-20, SR-25, SR-26, SR-27) | `tests/e2e/markers.spec.ts`, `tests/e2e/privacy-data.spec.ts`, `tests/wiring/delete-everything.test.ts`, `src/features/in-page/infrastructure/linkedin/read-post.test.ts`, `tests/contract/openai.test.ts`, `tests/contract/gemini.test.ts` |
| V15 Secure Coding and Architecture | Yes | Fixed versions of dependencies, borders between parts checked by lint (SR-23, ADRs) | `tests/lint/rules.test.ts`, `scripts/install-gitleaks.test.ts`, `.github/workflows/ci.yml` |
| V16 Security Logging and Error Handling | Partly | Only allow-listed fields are logged, in memory; errors have codes and no content (SR-19). Central logs: N/A, no server and no telemetry | `src/shared/lib/logger.test.ts`, `src/shared/storage/session-store.test.ts`, `tests/e2e/markers.spec.ts` |
| V17 WebRTC | N/A | Not used | |

## Findings of the sweep

| Finding | Severity | State |
|---|---|---|
| Chrome wrote what a user typed in a text area of a Luddy tab to its profile, unencrypted, to restore the tab later: the whole voice form, and a post or a draft if the panel page was open as a tab. Keys were not among it. "Delete everything" could not reach it | Medium | Fixed: `src/shared/ui/textarea.tsx`. `tests/e2e/markers.spec.ts` found it and guards it |
| The bundle holds two places in which zod could make code from a text | Low | Not reachable: `jitless` is set (`src/shared/messaging/contracts.test.ts`) and Chrome refuses it. The scan lets only these exact words through |

No finding of high or critical severity is known from this sweep.

## Limits

- The files of the profile are searched for each marker as UTF-8 and UTF-16. A control marker shows that the search finds what Chrome's database holds. A file in which Chrome splits, compresses or encrypts a word would not show it.
- What Chrome sends to a content script is held back by its schema (`src/shared/messaging/contracts.test.ts`); the marker session records the messages to pages of Luddy only.
- This is the work of the author of the code. The independent review and the QA stage are separate.
- What stays of the invisible signs can carry a little that nobody sees, and the amount grows with the length of the text: up to 1.6 bits for each letter of a script with joiners (Arabic, Hindi and others), 2.6 for an emoji or a Syriac letter, and 4.3 for a Mongolian letter. So 25 Mongolian letters can hide about 13 bytes. Taking these signs out would misspell those languages. All selectors for Han characters, the 16 controls for hieroglyphs, and the variants of digits, `#` and `*` that make no key are removed. Signs of format that a browser draws, such as the Arabic ones around numbers, stay.
- The check for copied writing samples finds an accidental copy. A few visible insertions or letters that look alike get past it, as do a retelling and a translation. A hostile post can ask for exactly that. What protects the user is that nothing is posted without them.
- In a build without in-page mode, the marker session does not test that names are taken out of page details, because that build reads no page. It tests what is promised there: selected and pasted text is sent as it is, names included, nothing else of the open LinkedIn page is sent, and none of it is on disk, in logs or in the counts. CI runs it on the parts of the first release (`pnpm test:e2e:first-release`), in Chromium only.
- The release command cannot protect itself. `scripts/package-release.mjs`, the two scripts that it loads, and `git`, `tar`, `node` and `pnpm` come from the computer that runs it. pnpm finds a changed file in its store by size and time only. `LUDDY_CHANNEL=beta pnpm build` checks the approvals and nothing else. `release/README.md` says all this too.
