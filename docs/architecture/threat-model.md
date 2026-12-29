# Threat Model — Luddy

Method: STRIDE per trust boundary. Baseline: `standards/security.md` (OWASP ASVS 5.0.0 Level 2, because post text and names are personal data; NFR-5). Chapter-by-chapter applicability is in §6.

Labels such as [L1] and [D8] refer to `docs/architecture/architecture.md` §13. No product code exists yet: every "Verified by" entry is a planned check, not a result.

## 1. Assets
| Asset | Why it matters | Classification |
|---|---|---|
| Provider and Tavily keys | Theft lets someone spend the user's money and may expose their provider data | sensitive |
| Consent, mode, active provider and endpoint | Decide whether and where text is sent | internal; high integrity |
| Post text, comments, pasted text | Other people's words and names | personal |
| Voice profile and writing samples | Describes the user; could help someone imitate them | personal |
| Drafts and research results | Show what the user is thinking of saying | personal |
| The user's LinkedIn account | Can be restricted (R1); an unwanted action would damage reputation | sensitive |
| Trust in verdicts | A false verdict with a convincing source can mislead the user and others | internal |
| The user's provider budget | Page scripts or a fault could start paid requests | internal |
| Extension package and store account | A hostile update would reach every user | internal |

## 2. Data flow & trust boundaries
```mermaid
flowchart LR
  subgraph B1[Untrusted: LinkedIn page]
    PG[Page scripts and post text]
  end
  subgraph B2[Partly trusted: Luddy scripts in the page]
    CS[Trigger and card]
  end
  subgraph B3[Trusted: extension origin]
    SW[Service worker]
    UI[Side panel and app page]
    ST[(IndexedDB and storage.session)]
  end
  subgraph B4[Untrusted answers: internet]
    PR[(AI providers)]
    TV[(Tavily)]
    WEB[Web pages found by search]
  end
  subgraph B5[User's computer]
    OL[(Ollama or local endpoint)]
    DISK[(Chrome profile on disk)]
  end
  PG -- TB1: DOM --> CS
  CS -- TB2: runtime messages --> SW
  UI -- TB3: runtime messages --> SW
  SW -- TB4: storage --> ST
  ST -- TB5: files --> DISK
  SW -- TB6: HTTPS --> PR
  SW -- TB6: HTTPS --> TV
  WEB -- TB6: content inside answers --> PR
  SW -- TB7: loopback HTTP --> OL
```

| Boundary | Crossing |
|---|---|
| TB1 | LinkedIn's page and Luddy's scripts share a DOM |
| TB2 | Messages from the page's process to the service worker |
| TB3 | Messages from Luddy's own pages, including user input |
| TB4, TB5 | Storage, and the profile on disk |
| TB6 | Requests to providers and Tavily, and their answers |
| TB7 | Requests to loopback, where any local program may be listening |
| TB8 | Build, dependencies and store release (outside the diagram) |

## 3. Threats
Likelihood and impact are before mitigation: L, M or H.

| ID | Boundary / component | STRIDE | Threat | Likelihood | Impact | Mitigation | Requirement / test |
|---|---|---|---|---|---|---|---|
| T1 | TB2: page process → worker | Spoofing | A compromised page process forges messages to use the user's key or read data | L | H | Sender and frame check; page messages carry only text and a task name; answers contain no secrets; limits on page jobs | SR-1, SR-2, SR-3 |
| T2 | TB1: page → trigger and card | Spoofing | A page script fakes a click to start a paid request or insert text | M | M | Closed shadow root; handlers require `event.isTrusted`; consent; job limits | SR-3, SR-4 |
| T3 | TB1 | Tampering | Luddy activates a LinkedIn control, or text ends up posted | L | H | No code calls click, submit or key events on host elements. The composer check places text only in the matched editor. Spies in every journey | SR-5 |
| T4 | TB1 | Information disclosure | Luddy reads content before activation, or reads private messages | M | H | Structure-only detection; reader runs only from a trusted activation; messaging paths and message windows excluded in the script and again in the worker | SR-6, SR-7 |
| T5 | TB1 | Information disclosure | LinkedIn's scripts observe Luddy: element presence, keys typed in the card, inserted text | H | L | Closed shadow root; key events stopped from bubbling; no files exposed to pages; side panel as the private alternative. Presence is not hidden, by policy (NG7) | SR-4, SR-8; residual in §5 |
| T6 | TB3, TB6 | Information disclosure | Text goes to a destination the user did not see, such as after a settings change in another tab | M | H | `destinationId` compared before sending; one active provider; redirects refused | SR-9 |
| T7 | TB1, TB6: prompts | Tampering | Instructions in a post or comment change a draft, for example to add a link or an insult | H | M | Drafting has no tools; text is passed as marked data; links in drafts are replaced by a visible gap; the user edits and posts | SR-10, SR-11 |
| T8 | TB6: search results | Tampering | A web page tells the model to report a claim as supported | M | H | The comparison step returns source IDs only; no source means insufficient evidence; sources always visible | SR-12, SR-13 |
| T9 | TB6 | Information disclosure | Injected text makes the model leak the voice profile or other content through a search query or link | M | M | The search step receives one claim and nothing else; the voice profile is used only in drafting, which has no network tool; no images or links load by themselves | SR-10, SR-14 |
| T10 | TB6: rendering | Elevation | Model or search output runs as code in the card or in Luddy's pages | M | H | React text only; no HTML sinks; strict CSP; only `http` and `https` links, opened on click with `noopener noreferrer` | SR-11, SR-15 |
| T11 | TB6 | Tampering | The model invents a source or a verdict without a search source | H | H | URLs come from the registry, never from model text; claims-only mode has no verdict type at all | SR-12, SR-13 |
| T12 | TB3: endpoint setting | Information disclosure | A malicious or mistyped endpoint receives a key, or reaches a device on the local network | M | H | HTTPS except loopback; URL rules; each key record holds the origin it may be sent to, authenticated with the ciphertext and checked before each use; Chrome's permission prompt names the host; redirects refused; cookies omitted | SR-9, SR-16 |
| T13 | TB4, TB5 | Information disclosure | Someone copies the Chrome profile or a backup, or malware reads it | M | H | AES-GCM at rest, session-only option, key deletion, plain wording about limits. Does not stop malware or a full profile copy | SR-17, SR-18; residual in §5 |
| T14 | TB2, TB4 | Information disclosure | Keys or text leak through logs, errors, exports or messages | M | H | No message returns a key; field allow-list in the logger; generic errors; export schema has no text field | SR-2, SR-19 |
| T15 | TB6 | Information disclosure | Providers keep post text longer than the user expects | H | M | `store: false` for OpenAI and Gemini; disclosure; destination line; local option. Provider policies still apply | SR-20 |
| T16 | TB6, TB7 | Denial of service | A slow, endless or huge answer hangs Luddy or runs up cost | M | M | Time limits, 2 MB cap, output token cap, cancel, no retries, at most two jobs | SR-21 |
| T17 | TB7 | Spoofing | Another local program listens on the Ollama port and receives text | L | M | Loopback only; the address is shown; no key is sent to Ollama. Cannot be fully prevented | SR-16; residual in §5 |
| T18 | TB7 | Elevation | Setup advice lets every extension use the user's Ollama | M | M | Instructions contain only Luddy's exact origin. Luddy does not rewrite its `Origin` header to get round the check | SR-22 |
| T19 | TB3 | Repudiation | It is unclear whether the user agreed, or what was shown | L | M | Consent stores version and time; a changed disclosure asks again; the search notice is recorded per service and enforced in the worker | SR-7 |
| T20 | TB8 | Tampering | A compromised dependency or build ships hostile code | M | H | Pinned versions, lock file, 7-day minimum age, audit, few runtime dependencies, actions pinned to SHAs, no remote code, manifest snapshot, manual release | SR-23 |
| T21 | TB8 | Elevation | An update quietly widens permissions | L | H | Exact-match manifest test; ADR needed for any change | SR-8, SR-23 |
| T22 | TB1: the LinkedIn account | Denial of service | LinkedIn detects Luddy and restricts the user (PRD R1, R2) | M | H | Disclosure, side-panel-only mode, no automation, release check. **Open: not accepted by anyone** | SR-24; §5 |
| T23 | TB4 | Tampering | "Delete everything" leaves data behind | M | H | One deletion routine over a list of stores; a test fails if a new store is not on the list | SR-18 |
| T24 | TB2, TB4: page process → stored state | Tampering, elevation | A compromised page process writes to extension storage directly, without a message. It restores withdrawn consent, changes the mode, or switches from a local to a cloud provider. Shown to work against `storage.local` in Chrome 116 [L7] | L | H | Consent, settings and counts are in extension-origin IndexedDB, which page processes cannot open. `storage.local` and `storage.sync` are not used at all. Only the worker writes state | SR-26 |
| T25 | TB7 | Information disclosure | A cloud model, or a local server that forwards text, is shown as "on this device", for example Ollama reached through the OpenAI-compatible option | M | H | Ollama is recognised by its own endpoint and sent to the Ollama option. Other local servers never get the "on this device" line | SR-27 |
| T26 | TB7 | Tampering | A local model silently drops part of the text or the instructions because its context is too small. The draft or verdict then rests on partial text, or safety instructions are lost | M | M | Text budget, notice before sending, `truncate: false` for Ollama. Other local servers may still cut text | SR-28 |
| T27 | TB2, TB3 | Tampering | A forged "draft from findings" request adds false findings or sources to a draft | L | M | IDs only; the worker loads findings from its own session store and checks tab, source text and use | SR-29 |

## 4. Security requirements derived
| ID | Requirement | Verified by |
|---|---|---|
| SR-1 | The worker shall reject any message whose sender ID, origin, frame or path is not allowed for that message type | Unit tests for allowed and denied senders of every type |
| SR-2 | No message to any page or script shall contain a full key. A page script shall never receive the voice profile | Schema test over all response types; end-to-end test with a marker key searched for in the page, messages, logs and export |
| SR-3 | Every message shall pass a strict schema with length limits. Page messages shall not be able to name a URL, provider, model or prompt. Page-started jobs are limited to 10 a minute | Unit and fuzz tests |
| SR-4 | In-page UI shall use a closed shadow root in production, and shall act only on trusted events | Production-build test: `shadowRoot` is null and synthetic clicks do nothing |
| SR-5 | Luddy shall never activate a LinkedIn control. Text enters only the editor matched to the chosen post or comment, after an Insert action | Spies on all fixture controls in every journey; lint rule against click and submit calls in `in-page` |
| SR-6 | Before activation, Luddy shall not read text content | Unit test with trapped text getters; end-to-end test with an empty request log after scrolling |
| SR-7 | Reading and sending shall need a current consent, enforced in the worker. On messaging pages Luddy adds nothing, reads nothing and discards selections. Searching needs an accepted notice for the current search service | Unit tests of the gate; end-to-end tests for declined, withdrawn and messaging cases |
| SR-8 | The manifest shall match the approved snapshot: four permissions, no required hosts, no web-accessible resources, no external connections | `scripts/check-manifest` in CI |
| SR-9 | A request shall go only to the origin of the destination shown to the user, over HTTPS or loopback HTTP, with redirects refused and cookies omitted | Unit tests of the guarded fetch; end-to-end test that changes provider between display and send |
| SR-10 | Drafting and comparison calls shall declare no tools. The search call shall contain one claim, and no voice profile, other claims or full post | Contract tests on request bodies |
| SR-11 | Model output shall be validated before display, rendered as text, cleaned of invisible and direction-control characters, and never shown raw. Links in drafts that the user did not select become a gap to fill | Injection set of at least 30 cases |
| SR-12 | A displayed source shall come from the search response. A source ID that is not in the registry is dropped | Unit and injection tests with invented URLs |
| SR-13 | Supported, disputed and mixed shall need at least one registered source for that claim. Otherwise the status is insufficient evidence. Without a search source no verdict can be represented | Type design, plus 100% coverage of the verdict rule |
| SR-14 | Luddy shall load no remote image, font, script or preview | CSP test; empty request log while results render |
| SR-15 | Extension pages shall use the CSP in architecture §8. The code shall contain no HTML sinks, `eval` or remote code | ESLint `no-unsanitized` and `react/no-danger`; manifest test; bundle scan |
| SR-16 | Custom endpoints shall be HTTPS, or HTTP to exactly `localhost` or `127.0.0.1`. User info, fragments and the LinkedIn host are refused. A key shall be sent only to the origin stored and authenticated in its record. Changing an endpoint's origin requires entering its key again | Unit tests with a table of hostile URLs; test that a changed `baseUrl` or a changed origin in the record stops the call |
| SR-17 | Stored keys and the voice profile shall be encrypted with AES-GCM 256, a new random IV for each write, and a non-extractable key, in extension-origin IndexedDB. Session-only keys are never written to disk | Unit tests; end-to-end search of the profile folder for a marker key |
| SR-18 | Each item in the FR-25 list shall be deletable alone, and "Delete everything" shall leave all stores empty and all optional hosts given up | End-to-end test; store-list test |
| SR-19 | Logs, diagnostics, counts and exports shall contain only allow-listed fields | Type-level allow-list; marker test |
| SR-20 | OpenAI and Gemini requests shall set `store: false` | Contract tests |
| SR-21 | Every call shall have a time limit, a size limit and a cancel path, and shall never be repeated automatically | Contract tests for slow, endless and oversized answers |
| SR-22 | Ollama instructions shall contain only Luddy's own origin. Luddy shall not change `Origin` headers | Unit test; no `declarativeNetRequest` in the manifest |
| SR-23 | Releases shall pass secret scan, dependency audit with no open high or critical finding, and the manifest snapshot, and be published by hand | CI and deployment checklist |
| SR-24 | A release package shall not be built while a required approval is missing from `release/policy.json` | Unit tests of `check-release`, including a missing file, missing name, date or evidence, a `rejected` decision, and approval for beta used for public |
| SR-25 | Names and profile links from page details shall be replaced by roles before the text leaves the page script | Adapter tests with marker names |
| SR-26 | Consent, mode, provider settings, search notice and counts shall be stored only in extension-origin IndexedDB and written only by the worker. The code shall not use `storage.local` or `storage.sync` | Lint rule. End-to-end test on Chrome 116 and current Chromium: a hostile content script writes consent and provider values to every storage area it can reach; the worker still refuses to send |
| SR-27 | "On this device" shall be shown only for the Ollama provider, on loopback, with a model that Ollama lists as local. A loopback custom endpoint that answers as Ollama is refused before any text is sent | Contract tests with cloud, local and unknown models on both provider types |
| SR-28 | Text for a loopback model shall fit the budget in architecture §7.4. The user is told before sending if post or comment text is left out. Ollama requests set `truncate: false` and `shift: false` | Unit tests with English, Arabic, Chinese and emoji text; contract test of the request and of the "too long" error |
| SR-29 | A draft from findings shall use only 1 to 5 claims with registered sources, loaded by the worker from the same tab and source text, once per intent. Links come from the registry | Unit tests for wrong tab, reused intent, unknown ID, and claim without a source |

## 5. Residual risks accepted
**None has been accepted.** No person has accepted any risk, and this document does not do so for anyone. The first table lists high risks that are open and what they block. `check-release` is planned to stop a release by mistake (SR-24). These are rules backed by a script, not technical barriers: someone with write access could edit `release/policy.json` or build without the script (architecture §9). The script does not exist yet. No release is planned before the decisions are made, so no user is exposed at this stage.

| Risk | Reason accepted | Accepted by | Date |
|---|---|---|---|
| None | N/A — no risk has been accepted | – | – |

**High risks that are open**

| Risk | Mitigation in place | What remains | Decision needed from | Blocks |
|---|---|---|---|---|
| R1 / T22: LinkedIn restricts a user's account | Side-panel-only mode with no site access; one post per click; no automation or LinkedIn endpoints; disclosure before use; release check | High. Both modes may still conflict with LinkedIn's terms | Project owner | Beta and public release |
| R6 / T15: legal basis and data processing terms for sending other people's personal data | Read on request; names in page details replaced; `store: false`; messages excluded; local models | High until reviewed. Names inside text are still sent. Until settled, only synthetic text is used | Project owner, with legal advice | Beta and public release. Stricter than the PRD, because beta testers would already send real posts |
| Q7: Gemini's business-use wording | Built with mocks only; left out of release builds | Unknown whether individual users may connect their own key | Project owner, with legal advice | Gemini in any release |
| Q8: Tavily's business-use wording and licence over queries | Own key per user; one claim per query; `include_answer: false`; left out of release builds | Unknown whether personal use is allowed; queries may be kept and used. While open, only OpenAI and Anthropic users get verdicts (scope decision S1, architecture §10) | Project owner, with legal advice | Tavily in any release |
| C1: LinkedIn's real markup has not been seen | Several agreeing signals; no control when unsure; side panel | High until calibrated on real pages | Project owner, after deciding on R1 | In-page mode in any release |

**Lower risks that remain after mitigation, for the project owner to review**

| Risk | Residual | Why it remains |
|---|---|---|
| T13: malware, an unlocked profile or a full copy of the profile can recover keys | Medium | Chrome gives extensions no operating-system key store. A passphrase would help only while Chrome is closed, at a high cost in usability (ADR-0003) |
| T7, T8: a hostile post or page produces a misleading draft or verdict | Medium | No known technique fully prevents prompt injection. Harm is limited to text that the user reads first |
| T5: LinkedIn can tell that in-page mode is active and can see keys typed in the card | Low | Follows from working inside the page. Side-panel-only mode avoids it |
| T17: another local program pretends to be Ollama | Low | Loopback has no identity check |
| Text selected in LinkedIn's floating message window in side-panel-only mode | Medium | Chrome reports the main page's address. The note is the only safeguard |

## 6. ASVS 5.0.0 Level 2 applicability
Requested by NFR-5. This is a chapter-level view; the specification and QA stages check individual requirements.

| Chapter | Applies | Reason or coverage |
|---|---|---|
| V1 Encoding and Sanitization | Yes | SR-11, SR-15. No SQL, shell or LDAP |
| V2 Validation and Business Logic | Yes | SR-3, SR-13, SR-21 |
| V3 Web Frontend Security | Partly | CSP and message checks: SR-1, SR-15. Cookies, HSTS and CORS headers: N/A — no web server |
| V4 API and Web Service | Partly | Client side only: SR-9, SR-21. N/A for serving — no HTTP API |
| V5 File Handling | N/A | No uploads. The only file is the usage export the user saves |
| V6 Authentication | N/A | No Luddy accounts or passwords |
| V7 Session Management | N/A | No server sessions |
| V8 Authorization | Yes | The message gate and its stored state: SR-1, SR-7, SR-26 |
| V9 Self-contained Tokens | N/A | Luddy issues and checks no tokens |
| V10 OAuth and OIDC | N/A | Not used |
| V11 Cryptography | Yes | SR-17, Web Crypto only |
| V12 Secure Communication | Yes | SR-9. Plain HTTP only on loopback |
| V13 Configuration | Yes | SR-8, SR-23, SR-24 |
| V14 Data Protection | Yes | SR-2, SR-6, SR-18, SR-20, SR-25, SR-26, SR-27 |
| V15 Secure Coding and Architecture | Yes | SR-23, ADRs |
| V16 Security Logging and Error Handling | Partly | SR-19 and local diagnostics. Central logs and alerts: N/A — no server and no telemetry (NFR-9) |
| V17 WebRTC | N/A | Not used |

From `standards/security.md`, also N/A for the same reasons: parameterised SQL, password storage, session cookies, CSRF, HSTS and server headers, malware scanning of uploads, and database backups.
