# PRD — Luddy

| Field | Value |
|---|---|
| Owner (PM) | Product manager (BMAD PM role; the project owner confirms) |
| Version | 0.2 |
| Status | In review |
| Last updated | 2026-12-23 |
| Related | `docs/product/brief.md` (source IDs `[S#]` refer to its §9), `docs/idea.md` |

## 1. Summary
Luddy is a desktop Chrome extension that helps people take part in public LinkedIn conversations. On request, it reads the post the user is viewing, drafts comments or replies in the user's voice, and checks the post's claims against cited sources. The user picks the AI: a cloud provider with their own key, an OpenAI-compatible endpoint, or a local model. Luddy has no server and never posts, sends, likes, connects or navigates. LinkedIn's terms do not permit extensions that copy content or add elements to its pages, so Luddy discloses that risk before use and offers a mode that adds nothing to the page.

## 2. Goals & non-goals
**Goals** (targets are assumptions, measured as described in §6)
- G1: ≥ 60% of beta testers complete setup and get a first suggestion within 24 hours of installing. Testers who send no summary count as not activated (§6).
- G2: ≥ 40% of suggestion sets are used (inserted or copied).
- G3: 100% of factual verdicts show at least one source, or say that evidence is insufficient.
- G4: All five provider types (four if Gemini is left out under Q7) pass one shared behaviour test suite, using mocks.
- G5: 0 LinkedIn submissions made by Luddy, and 0 requests carrying page content without a user action.
- G6: ≥ 25% of activated beta users are active in week 4.

**Non-goals**
- NG1: Automatic or bulk commenting, posting, messaging, liking, connecting, following or navigating.
- NG2: Private message support in the MVP.
- NG3: Profile scraping, lead generation, background collection, or use of LinkedIn private APIs.
- NG4: Luddy accounts, backend, billing, cloud sync, team features or remote telemetry.
- NG5: Firefox, Safari, mobile, or networks other than LinkedIn.
- NG6: Writing or scheduling original posts; engagement analytics.
- NG7: Hiding or disguising Luddy from LinkedIn, or bypassing any access control.
- NG8: Claiming to be approved by, affiliated with or compliant with LinkedIn.
- NG9: Images, video, documents or linked articles inside posts. The MVP reads text only, and says so.

## 3. Users & journeys
Personas are defined in brief §3 and are assumptions.

| ID | Persona | Journey (user story) | Priority |
|---|---|---|---|
| J1 | Maya | As a LinkedIn user, I want comment suggestions based on a post and its visible discussion, so that I can contribute something natural and relevant. | Must |
| J2 | Daniel | As a LinkedIn user, I want reply suggestions for a comment in a public thread, so that I can respond professionally in context. | Must |
| J3 | Maya | As a LinkedIn user, I want to research and fact-check a post in place, so that I can judge its claims and add informed context. | Must |
| J4 | Priya | As a user, I want to understand the risks, choose a mode and connect a cloud or local AI, so that I control cost, privacy and exposure. | Must |
| J5 | Daniel | As a user, I want to set my tone, expertise and language, so that suggestions sound like me. | Must |

**Traceability**

| Journey | Requirements |
|---|---|
| J1 | FR-1 to FR-9, FR-18, FR-23, FR-24, FR-28 |
| J2 | FR-1 to FR-10, FR-18, FR-23, FR-24, FR-28 |
| J3 | FR-1 to FR-3, FR-11 to FR-15, FR-18, FR-23, FR-24, FR-27 |
| J4 | FR-16 to FR-21, FR-25, FR-26 |
| J5 | FR-22 |

## 4. Functional requirements
**Terms.** *Post context* is the text of the chosen post plus the visible comments in its thread. *Cloud* is any endpoint outside the user's computer. *Composer* is LinkedIn's comment or reply box. *Set* is the group of drafts from one request.

| ID | Requirement | Journey | Priority (MoSCoW) | Acceptance (summary) |
|---|---|---|---|---|
| FR-1 | In in-page mode, the system shall show one clearly Luddy-branded control on a supported post or composer. | J1, J2, J3 | Must | On fixture pages each supported post or composer has at most one control. It covers no LinkedIn control or advertisement and does not use LinkedIn's branding |
| FR-2 | The system shall extract post context only after the user activates Luddy for that post. Before that it may inspect page structure only to place its control. | J1, J2, J3 | Must | Loading and scrolling a fixture feed causes no text extraction and no provider or search request |
| FR-3 | The system shall use only text already displayed. It shall not expand threads, scroll, or call LinkedIn endpoints. If context is partial, it shall say so. | J1, J2, J3 | Must | Collapsed text stays collapsed; a "using visible text only" notice appears when the text is truncated |
| FR-4 | The system shall produce 3 distinct drafts per request, each with a stated angle (add insight, ask a question, offer a respectful counterpoint). | J1, J2 | Must | A valid mock response shows 3 labelled drafts. A malformed response shows an error with retry, never raw output |
| FR-5 | Drafts shall refer to the post's content, and shall not invent personal experience, credentials or statistics for the user. If a useful draft needs a personal detail, it shall contain a visible fill-in prompt. | J1, J2 | Must | With mocks: every draft request carries the post text and these rules; a draft with a fill-in prompt shows it clearly, and Insert and Copy warn while it remains. Real draft quality is measured separately ("Draft quality", §6) and is not part of this acceptance |
| FR-6 | The user shall be able to edit a draft, regenerate the set, and make a draft shorter, or change its tone, before using it. | J1, J2 | Must | Each action works by keyboard; the user's edits are not lost without a warning |
| FR-7 | The system shall insert a draft into the composer only when the user chooses Insert. If the composer already has text, the user chooses to replace, append or cancel. | J1, J2 | Must | The text appears in the fixture composer and stays editable; existing text is never overwritten silently |
| FR-8 | The system shall never activate a LinkedIn submit, send, react, connect, follow or navigation control. | J1, J2 | Must | Tests spy on every such fixture control in all journeys and record 0 activations |
| FR-9 | The system shall always offer Copy, and shall fall back to it when insertion fails. | J1, J2 | Must | With an unknown composer fixture, the draft is preserved and Copy works with a clear message |
| FR-10 | For replies, the system shall identify the target comment, include the parent post and visible thread, and show which comment is being answered. | J2 | Must | Nested-thread fixtures show the correct target; if the target is uncertain, the user is asked to select text |
| FR-11 | The system shall research one post on request and show a short neutral background summary and a list of up to 5 checkable claims, separated from opinion. | J3 | Must | A fixture post with mixed content gives claims and labels opinions as not checkable |
| FR-12 | With a search source, the system shall give each checked claim one status: supported, disputed, mixed, or insufficient evidence. The first three require at least one source returned by the search. | J3 | Must | A verdict without a matching retrieved source URL is shown as insufficient evidence. Model-invented URLs are never displayed |
| FR-13 | Each source shall show title, domain, link and, when available, date. Links open in a new tab on user click. Results shall say that AI can be wrong. | J3 | Must | Every displayed source is a visible, clickable link beside its claim |
| FR-14 | The system shall obtain evidence by native search with OpenAI and Anthropic, or by the user's Tavily key with any provider. Before the first search, it shall disclose that search queries leave the device and may cost money. | J3 | Must | Contract tests cover both paths. With a local model plus Tavily, the notice says that queries go to Tavily |
| FR-15 | Without a search source, the system shall give no verdicts. It shall list the claims as "not verified" with suggested search queries. | J3 | Must | Ollama without a search key shows no verdict in any mock response, even if the model returns one |
| FR-16 | Before reading any page content, the system shall show a plain-language disclosure of (a) what is read, (b) where it goes, (c) the LinkedIn account risk, (d) that author and commenter names are removed from page details but names inside the text may still be sent, and (e) that users must be 18 or older, and require an explicit action to agree. | J4 | Must | All five points are shown on the consent screen itself. All reading features stay disabled until consent. Declining is possible and leaves them off. The disclosure can be reopened in settings |
| FR-17 | The user shall choose in-page mode or side-panel-only mode, with neither preselected, and may change it later. LinkedIn site access is requested only for in-page mode. | J4 | Must | In side-panel-only mode Luddy adds no element to LinkedIn and holds no LinkedIn site permission |
| FR-18 | In side-panel-only mode, the user shall be able to supply text by selecting it and invoking Luddy, or by pasting it, and use every J1–J3 feature with Copy in place of Insert. | J1, J2, J3, J4 | Must | J1–J3 complete in this mode on a fixture page with no DOM change |
| FR-19 | The user shall be able to configure OpenAI, Anthropic, Google Gemini, an OpenAI-compatible endpoint (base URL, model, optional key) and Ollama, test each connection, and select the active provider and model. | J4 | Must | All five pass the shared contract suite. Invalid key, unknown model, quota, timeout and offline each show a distinct message with a next step |
| FR-20 | The system shall always show the active provider and model, and whether text leaves the device. It shall label a model "on this device" only when the endpoint is loopback and the model is not known to be a cloud model. | J4 | Must | The destination is visible before generation. For Ollama, setup explains the cloud-model exception [S23] |
| FR-21 | For Ollama, setup shall detect an unreachable server or a blocked origin and show the exact fix for Luddy's own extension origin. | J4 | Must | Both failures are simulated and show different instructions. The instructions do not recommend allowing all extensions |
| FR-22 | The user shall be able to set tone, expertise, output language, phrases to avoid and up to 3 writing samples. Every field is optional. By default, drafts use the language of the post. | J5 | Must | Saved values appear in the next mock request; the language override works; clearing the profile removes it |
| FR-23 | The system shall show loading, empty, partial, error and cancelled states. It shall let the user cancel a request, and shall not retry a paid request automatically. | J1, J2, J3 | Must | Cancelling aborts the mock request. A failure produces one request, and a retry only on user action |
| FR-24 | If a page is not recognised, the system shall leave LinkedIn unaffected and offer the side panel. It shall be inactive on messaging pages. | J1, J2, J3 | Must | Changed-markup fixtures show no broken page and a working fallback; messaging fixtures show no control and no extraction |
| FR-25 | The user shall be able to view and delete stored keys, voice profile, consent, local usage counts and the activation flag, individually or all at once. | J4 | Must | After "delete all", extension storage is empty and Luddy returns to first-run state |
| FR-26 | The user may export a content-free local usage summary as a file and see it before saving. | J4 | Should | The file has counts, dates, provider types, outcomes and the activation flag only; tests assert that it has no post text, draft, name, URL or key |
| FR-27 | The user may start a comment draft from a completed research result, with selected findings and their sources. | J3 | Could | The draft uses only selected findings; the user decides whether to include a link |
| FR-28 | In in-page mode, the system shall show the drafts, their loading and error states, and the edit, regenerate, tone, Insert and Copy actions inside LinkedIn's page, next to the composer in use. If no composer is open, they appear at the chosen post, and Luddy asks the user to open the comment box before inserting. In side-panel-only mode they appear in the side panel. | J1, J2 | Must | On comment and reply fixtures in in-page mode, the user generates, edits and inserts a draft without the side panel opening; the drafts are in the fixture page, next to the correct composer. With the composer closed, Luddy does not open it. In side-panel-only mode the fixture page is unchanged |

## 5. Non-functional requirements
| ID | Category | Requirement |
|---|---|---|
| NFR-1 | Performance: page impact | The script loaded on LinkedIn before user action is ≤ 60 KB gzipped, causes no main-thread task > 50 ms on the fixture feed, and adds < 0.01 CLS |
| NFR-2 | Performance: UI | INP < 200 ms. Luddy's surface shows its loading state within 200 ms of activation. Extension pages: LCP < 2.5 s, CLS < 0.1, JS ≤ 300 KB and CSS ≤ 50 KB gzipped per page, Lighthouse performance ≥ 90 where the tool supports the page |
| NFR-3 | Performance: generation | Luddy adds ≤ 300 ms p95 to provider time, measured with a mock. Requests time out at 60 s for suggestions and 120 s for research or local models, and can be cancelled. Provider speed is outside Luddy's control and is not a release gate |
| NFR-4 | Accessibility | WCAG 2.2 AA for every Luddy surface, including the parts shown inside LinkedIn: full keyboard use, visible focus, focus returned on close, results announced, status never by colour alone, contrast ≥ 4.5:1 for text and ≥ 3:1 for components, targets ≥ 24×24 px, reflow at 320 px, reduced motion. 0 serious or critical axe violations |
| NFR-5 | Security baseline | OWASP ASVS Level 2 where applicable to a client-only app, because post text and names are personal data. Non-applicable controls (such as server sessions) are listed with a reason in the threat model |
| NFR-6 | Security: keys | Keys are never exposed to page scripts, content scripts, logs, exports or errors, and never synced. They are encrypted at rest (AES-256 or equivalent), with a session-only option. The voice profile is also encrypted at rest [S8]. The UI states that this does not protect against malware or someone using the unlocked browser profile |
| NFR-7 | Security: untrusted content | Page text, model output and search results are validated and rendered as text, never as executable markup. Instructions found in them cannot cause an action, change settings or select a request destination. An injection test set is included |
| NFR-8 | Security: network | HTTPS only, except plain HTTP to loopback addresses. Requests go only to the configured provider, Tavily when enabled, or a user-entered endpoint granted at runtime. The page cannot choose a request destination |
| NFR-9 | Privacy | No Luddy server and no remote telemetry. Post context, drafts and research live in memory only and are cleared when the browser session ends or sooner. Author and commenter names and profile links from page metadata are replaced by roles before sending. Names inside the text itself may still be sent, and the disclosure says so |
| NFR-10 | Chrome Web Store compliance | Manifest V3; no remotely hosted code; the narrowest permissions, with site access requested when needed; one stated purpose ("help users understand and respond to public LinkedIn conversations"); in-product consent; a public privacy policy with a Limited Use statement; no obfuscated code [S6–S9] |
| NFR-11 | Availability | Luddy has no service of its own, so no uptime figure applies. If a provider is down or the device is offline, settings still open, LinkedIn is unaffected, unsaved drafts in the open surface are kept, and the user can switch provider. Generation failure rate < 5% in beta, excluding invalid keys and exhausted quota |
| NFR-12 | Maintainability | LinkedIn-specific page logic is isolated behind one adapter with versioned local fixtures. Target: restore a broken integration within 5 working days (assumption), with side-panel-only mode as the interim path |
| NFR-13 | Testability | All automated tests run offline with local fixtures and mocked providers. CI fails on any request to LinkedIn or a real provider. No real account, key or personal data in the repository. Diff coverage ≥ 80% |
| NFR-14 | Compatibility | Current and previous stable desktop Chrome, version 116 or later because the side panel needs it [S25]. Edge is expected to work and gets a smoke test only |
| NFR-15 | Localization | English interface, with text kept in resource files. Drafts may be in any language the model supports. Luddy displays and inserts Unicode and right-to-left text correctly. Dates follow the browser locale |

## 6. Analytics & success metrics
**Method.** Events are counted on the device and never sent. They hold an event name, date, provider type and outcome, with no content. Luddy also keeps the install time on the device and, 24 hours later or at the first set, records one flag, `activated_within_24h` (yes or no). The flag is exported; the install time is not. Beta testers may choose to export and share a summary (FR-26). If FR-26 is not built, testers report the on-screen counts and flag by hand (FR-25). 

**Testers who send no summary.** The project owner keeps a list of everyone given the beta build. All of them stay in the activation denominator unless they say they did not install, and those who send nothing count as **not activated**. An activated tester who sends no week-4 summary counts as **not retained**. Used suggestions and usefulness can only come from summaries received, so they are always reported with the response rate.

The sample is small and self-selected, so results guide decisions and prove nothing about the wider market. Chrome Web Store install totals are a secondary signal. Targets are assumptions.

| Metric | Definition | Target | Event(s) |
|---|---|---|---|
| Used suggestions (north star) | Median sets inserted or copied per weekly active tester | ≥ 3 per week | `draft_inserted`, `draft_copied` |
| Activation | Testers whose flag is yes (working provider and first set within 24 h of install), out of all testers given the build, less those who say they did not install | ≥ 60% | `activated_within_24h` flag, from `installed`, `provider_connected`, `suggestions_shown` |
| Usefulness | Sets with at least one draft inserted or copied, out of sets shown. Each set counts once | ≥ 40% | `suggestions_shown`, `draft_inserted`, `draft_copied` |
| Week-4 retention | Activated testers with any set or research result on days 22–28 after install, out of all activated testers | ≥ 25% | `suggestions_shown`, `research_shown` |
| Evidence integrity | Verdicts with a retrieved source, or marked insufficient, out of all verdicts | 100% | Automated test suite, not telemetry |
| Verdict quality | Agreement with human labels on ≥ 50 public claims, run by hand before release with a real model (see below) | ≥ 80% agreement; ≤ 5% confidently wrong | Evaluation report |
| Draft quality | Drafts that refer to the post and invent no experience, credentials or statistics, scored by hand against a written rubric on ≥ 30 synthetic posts (see below) | ≥ 90% | Evaluation report |
| Failure rate (guardrail) | Failed requests out of all requests, excluding invalid key, quota and user cancel | < 5% | `request_failed`, `request_completed` |
| Safety (guardrail) | LinkedIn submissions made by Luddy, or content requests without a user action | 0 | Automated test suite |
| Account risk (guardrail) | Restrictions reported by testers | 0; any report pauses wider release for review | Beta feedback |

The two quality evaluations need a real model, outside the automated tests. A local model through Ollama is enough and costs nothing in API fees; a cloud model needs the project owner's authorisation. Verdict quality also needs evidence: a Tavily key supplied by the project owner, or saved search results. The report names the model, and its results apply to that model only. Until they are run they must be reported as **not run**, never as passed.

## 7. Release plan
- **MVP:** J1–J5; all Must requirements (FR-1 to FR-25 and FR-28); FR-26 if time allows; all NFRs. Build order: (1) consent, storage and provider layer with mocks; (2) side-panel-only flow for J1–J3; (3) in-page adapter and in-page drafts for J1 and J2 (FR-28); (4) voice profile, hardening and accessibility. If scope must shrink, cut FR-26 and FR-27 first, then provider types in this order: Gemini, then OpenAI-compatible. At least one cloud provider and Ollama must remain.
- **Rollout:** unpacked build, then an unlisted beta, then public listing. Beta and public release need the project owner's authorisation and acceptance of risk R1.
- **Later (v1.1+):** private message replies after a privacy review; Gemini native search if its terms allow; a second search provider; Edge and Firefox support; images and linked articles; more interface languages; a paid hosted tier.

## 8. Dependencies & integrations
| Dependency | Use | Notes |
|---|---|---|
| LinkedIn website | Page context and composer | Undocumented and unapproved. No partnership or API. Can change or block Luddy at any time |
| OpenAI API | Drafts and native search | Search $10 per 1,000 calls plus tokens. Sources must be shown as prominent, clickable links [S10] |
| Anthropic API | Drafts and native search | Search $10 per 1,000 plus tokens; citations required. Advises against browser calls in general, needs a specific opt-in header, and some organisation settings block browser requests [S11] |
| Google Gemini API | Drafts, and claim analysis with Tavily | Native search is excluded from the MVP; see Q2 in §9. For end users in the EEA, Switzerland and the UK, apps may use only paid services; elsewhere, unpaid-tier content may be reviewed by people and used to improve products. The terms also say the API is for developers building "for professional or business purposes, not for consumer use"; see Q7 in §9 [S22] |
| OpenAI-compatible endpoints | Drafts | Behaviour varies, so only a documented minimum feature set is supported |
| Ollama | Local drafts and claim extraction | Must allow Luddy's extension origin. Some models run in Ollama's cloud. Its web search needs an Ollama account key [S23] |
| Tavily | Optional search for any provider | 1,000 free credits a month without a card, then $0.008 per credit [S24] |
| Chrome and the Chrome Web Store | Side panel, storage, distribution | Subject to review and policy change [S6–S9, S25] |

Teams: UX designer (disclosure, states), architect (threat model, adapters), project owner (terms, legal and spending decisions).

## 9. Risks, assumptions, open questions
### What LinkedIn's terms mean for users
LinkedIn's agreement prohibits using software, including browser plugins, to "scrape or copy the Services", and modifying the Services "such as by inserting elements into the Services" [S1, S2]. The help page ("Last updated: 2 weeks ago" when read on 2026-12-23) applies to "unauthorized" tools, names AI agents that copy data, and lists tools that act "automatically or via your interaction with the tool" [S2]. LinkedIn's definition of *automated comments* excludes comments posted by human action [S4]. That helps with one rule only and does not authorise Luddy.

**Residual risk, stated plainly.** Even with a human in the loop, in-page mode appears to conflict with these terms. Side-panel-only mode avoids adding elements, but copying content into an AI tool may still conflict. A user's features or account could be restricted, and Luddy could stop working without notice. This is a product reading, not legal advice.

### Register
| Item | Type | Owner | Resolution |
|---|---|---|---|
| R1. LinkedIn account restriction | Risk | Project owner | FR-3, FR-8, FR-16 to FR-18, NG1, NG7. Residual: **high**. Explicit acceptance needed before beta |
| R2. LinkedIn detects or blocks the extension [S5] | Risk | Project owner | Disclosed in FR-16; no evasion (NG7); terms re-read before each release |
| R3. Store rejection or removal | Risk | PM | NFR-10 and a pre-submission checklist. Residual: medium |
| R4. LinkedIn markup changes | Risk | Architect | FR-9, FR-24, NFR-12 |
| R5. Wrong or overconfident verdicts [S16, S21] | Risk | PM | FR-12, FR-13, FR-15; verdict evaluation in §6 |
| R6. Third-party personal data sent to providers | Risk | Project owner, with legal advice | FR-2, FR-16, FR-20, NFR-9. The legal basis and data agreement rest on the user's own provider account; this needs confirming before public release |
| R7. API key theft | Risk | Architect | NFR-6, NFR-8, threat model |
| R8. Setup deters non-technical users | Risk | UX designer | FR-19, FR-21; activation metric |
| R9. Problem and personas are unvalidated | Risk | PM | At least 5 interviews plus the beta |
| R10. Prompt injection | Risk | Architect | NFR-7, FR-8 |
| R11. Unexpected provider or search cost | Risk | PM | FR-14, FR-20, FR-23; no automatic retries |
| R12. Provider APIs change | Risk | Architect | Shared contract suite; each adapter isolated |
| Q1. Which providers ship? | Question: resolved | PM | **Decision:** OpenAI, Anthropic, Gemini, OpenAI-compatible and Ollama (FR-19), with a stated cut order in §7. Gemini ships only once Q7 is settled |
| Q2. How does fact-checking get live sources? | Question: resolved | PM | **Decision: both routes.** Native search for OpenAI and Anthropic, or the user's Tavily key with any provider. Gemini native search is excluded because its terms bar modifying grounded results or mixing other content into them, and require Google's search suggestions beside them, which conflicts with Luddy's verdict cards [S22] |
| Q3. What do local models do without search? | Question: resolved | PM | **Decision:** draft, summarise and list claims, with no verdicts (FR-15) |
| Q4. Are private messages in the MVP? | Question: resolved | PM; project owner confirms | **Assumption:** no. The user's brief says "conversations", which is read here as public comment threads. Messages hold other people's private communications and widen the scope |
| Q5. What do LinkedIn and Chrome Web Store rules permit? | Question: resolved | PM | **Finding:** LinkedIn's text does not permit this design without authorisation. The store allows necessary, disclosed and consented data use. See above, NFR-10 and FR-16 |
| Q6. Which interface languages? | Question: resolved | PM; project owner confirms | **Assumption:** English interface; drafts in the post's language (FR-22, NFR-15) |
| Q7. May individual users connect their own Gemini key to Luddy, given the terms' "for professional or business purposes, not for consumer use" wording [S22]? | Question: open | Project owner, with legal advice | Confirm before Gemini ships. It can be built and tested with mocks meanwhile. If the answer is no or unknown at release, leave Gemini out; the other four provider types are unaffected |
| A1. In-page mode stays in the MVP despite R1, because the user asked for suggestions inside LinkedIn (FR-28) | Assumption | Project owner | Confirm. The alternative is to ship side-panel-only |
| A2. Research appears in the side panel, not inside LinkedIn's page. The user still does not leave the page | Assumption | Project owner | Confirm at design review |
| A3. Users bring their own keys; the MVP is free | Assumption | Project owner | Confirm; revisit after the activation data |
| A4. Desktop Chrome first | Assumption | Project owner | Confirm |
| A5. Tavily is the one search provider, chosen for its free tier without a card. Brave ($5 per 1,000, with $5 monthly credit [S26]) was the alternative | Assumption | Architect | Re-check terms and cost in the architecture stage |
| A6. Metric targets and sample sizes are reasonable | Assumption | PM | Revise after the first 20 testers |
| A7. HTTP endpoints on a home or office network are unsupported; only loopback may use HTTP | Assumption | Architect | Revisit on user demand |
| A8. Users are adults. Gemini's terms bar services likely to be accessed by under-18s [S22] | Assumption | Project owner | State an 18+ requirement in the disclosure (FR-16) and the store listing |
| A9. Small team, no fixed deadline, no paid infrastructure | Assumption | Project owner | Confirm |

## 10. Approval
| Role | Name | Decision | Date |
|---|---|---|---|
| Product owner | Pending: autopilot gate review, with later confirmation by the project owner | Not yet decided | Not yet decided |
