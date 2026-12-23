# Architecture — Luddy

| Field | Value |
|---|---|
| Owner (architect) | Architect (BMAD architect role); the project owner confirms the assumptions in §10 |
| Status | In review |
| Inputs | `docs/product/prd.md` v0.2, `docs/design/ux-spec.md`, `docs/design/design-system.md` v0.1.1, `docs/design/accessibility.md`, `design/tokens.json` |
| ADRs | `docs/architecture/adr/` (0001 to 0007) |
| Threat model | `docs/architecture/threat-model.md` (SR-IDs and T-IDs used below) |

Evidence labels: **[D#]** is a documentation page and **[L#]** is a local experiment. Both are listed in §13. All were read or run on 2026-12-23.

## 1. Context & drivers
- Key requirements: FR-2, FR-7, FR-8, FR-12, FR-16 to FR-21, FR-24, FR-25, FR-28; NFR-1, NFR-3, NFR-6 to NFR-10, NFR-12, NFR-13.
- Constraints: Manifest V3; no Luddy server; users bring their own keys or a local model; no paid services, accounts or LinkedIn access during development; English interface; small team; one implementation cycle; Chrome 116 or later.
- Quality attributes ranked: 1. privacy and security 2. evidence integrity 3. resilience to LinkedIn changes 4. low impact on LinkedIn's page 5. accessibility 6. simplicity and time to MVP 7. provider breadth. The order is an assumption drawn from the PRD goals.

**Quality attributes and NFRs mapped to decisions**

| Driver | Decision | Where |
|---|---|---|
| Rank 1; NFR-5 to NFR-9 | Only the service worker holds keys and calls the network. Secrets, consent and settings live in extension-origin IndexedDB. One guarded `fetch`. Every message is checked against a schema and the sender | ADR-0002, 0003, 0005; §7 |
| Rank 2; FR-12 to FR-15 | Verdicts cite source IDs from a registry that code builds. Code, not the model, decides whether a verdict may be shown | ADR-0006 |
| Rank 3; NFR-12, FR-24 | One LinkedIn adapter with versioned fixtures. Uncertain means no control. The side panel always works | ADR-0007 |
| Rank 4; NFR-1 | A small script without React before activation. The card is injected after a click | ADR-0002, 0007; §8 |
| Rank 5; NFR-4 | Radix primitives, closed shadow root, no portals in the page, axe in end-to-end tests | ADR-0001, 0007 |
| Rank 6 | One package, no backend, no database server, no global state library | ADR-0001; §5 |
| Rank 7; FR-19 | One `ModelProvider` interface, five adapters, one contract suite | ADR-0005 |
| NFR-2 | The trigger script draws the card's frame at once; React then fills it. Budgets in §8 | ADR-0007 |
| NFR-3 | Streaming transport, fixed time limits, `AbortSignal`, 20-second heartbeat | ADR-0002 |
| NFR-10 | No remote code or remote configuration; optional host access; manifest snapshot test | ADR-0004 |
| NFR-11 | Provider errors map to E1–E13; drafts and settings do not depend on the network | §7, §8 |
| NFR-13 | Loopback mock server and a browser that cannot resolve any other host | §9 |
| NFR-14 | `minimum_chrome_version: 116`; tests run on Chrome 116 and current Chromium | §9 |
| NFR-15 | Typed string resource; `dir="auto"`; `Intl` for dates and numbers | §8 |

## 2. System context (C4 level 1)
```mermaid
flowchart LR
  user([LinkedIn user]) --> luddy[Luddy Chrome extension]
  luddy <-->|reads a post on request, inserts a draft on request| li[LinkedIn page in the browser]
  luddy -->|HTTPS, user's key| cloud[(OpenAI, Anthropic, Gemini or a custom endpoint)]
  luddy -->|HTTP, loopback only| local[(Ollama or a local endpoint)]
  local -.->|only if the user picks a cloud model| ocloud[(Ollama cloud)]
  luddy -->|HTTPS, search queries, user's key| tavily[(Tavily)]
```
Luddy has no server. Nothing is sent to its makers.

## 3. Containers (C4 level 2)
```mermaid
flowchart TB
  subgraph page[LinkedIn tab, untrusted page]
    trig[Trigger script<br/>adapter, no React]
    card[Card script<br/>React in a closed shadow root]
  end
  subgraph ext[Extension origin, trusted]
    sw[Service worker<br/>policy, jobs, keys, network]
    panel[Side panel]
    app[App page<br/>onboarding and settings]
    idb[(IndexedDB<br/>encrypted secrets and voice,<br/>consent, settings, counts)]
    ses[(storage.session<br/>drafts, results, session keys)]
  end
  trig -->|messages without secrets| sw
  card -->|job port| sw
  panel -->|job port| sw
  app -->|messages| sw
  sw --> idb
  sw --> ses
  sw -->|guarded fetch| net[(Providers and Tavily)]
```

| Container | Technology | Responsibility | Data owned |
|---|---|---|---|
| Trigger script | TypeScript, no framework. Registered at runtime with `chrome.scripting` in in-page mode only | Classify the page, place one control per post, read a post after activation, insert text, show the card's frame | None |
| Card script | React, Radix, Tailwind. Injected with `chrome.scripting.executeScript` after activation | Draft card (IP2) | UI state only |
| Service worker | TypeScript, Zod | Consent and mode checks, jobs, prompts, provider and search calls, validation, storage, context menu | The only context that decrypts keys or calls the network |
| Side panel | React page `sidepanel.html` | SP1 to SP3 | UI state only |
| App page | React page `app.html` with hash routes | OB1 to OB4, ST1 to ST5, permission prompts | Form state only |
| Database | N/A — no server database. Browser storage is described in §6 | – | – |

**Who may do what**

| Capability | Trigger and card | Side panel | App page | Service worker |
|---|---|---|---|---|
| See a full API key | Never | Never | Only what the user is typing | Yes, for the length of a call |
| Call a provider or Tavily | No | No | No | Yes |
| Read LinkedIn's page | Yes, after activation | No | No | No |
| Choose a URL to fetch | No | No | Can save an endpoint; the worker validates it | Yes, from saved settings |
| Request permissions | No (Chrome does not allow it) | Yes | Yes | No |

## 4. Tech stack decisions
| Concern | Choice | Alternatives considered | ADR |
|---|---|---|---|
| Frontend | WXT 0.21.5 on Vite 8.4.4, React 19.3.1, TypeScript 6.0.3 strict, Tailwind CSS 4.3.5, shadcn/ui on Radix 1.8.4, Inter | Plain Vite, CRXJS 3.0.0, Plasmo 0.90.5, Next.js | ADR-0001 |
| Backend | None. The service worker is the application core | A key-holding proxy server; an offscreen document | ADR-0001, 0002 |
| Data | IndexedDB, and `chrome.storage.session` for the browser session | PostgreSQL with an ORM (no server exists) | ADR-0001, 0003 |
| Auth | N/A for users — there are no Luddy accounts. Provider keys belong to the user | OIDC (nothing to sign in to) | ADR-0003 |
| Provider access | Thin adapters over one guarded `fetch` | Official SDKs; Vercel AI SDK | ADR-0005 |
| Hosting/CI | GitHub Actions; Chrome Web Store for distribution | – | §9 |
| Design tokens pipeline | `design/tokens.json` → `scripts/build-tokens.mjs` → two CSS files: `:root`/`.dark` for extension pages, `:host` in px for the page | Style Dictionary (more than two outputs need) | ADR-0001, 0007 |

The pinned set was installed, type-checked and built in a scratch project [L6]. TypeScript 7 and ESLint 10 exist but are not used yet, because `typescript-eslint` and `eslint-plugin-jsx-a11y` do not declare support for them.

## 5. Code structure
```
luddy/
  wxt.config.ts                 manifest, build modes: dev, e2e, beta, production
  design/tokens.json            source of truth for visual values
  release/policy.json           release approvals. By rule, only the project owner fills it in (§9)
  scripts/                      build-tokens, check-contrast, check-manifest,
                                check-release, sanitize-fixture
  src/
    entrypoints/                thin start-up code only
      background.ts             service worker
      trigger.ts                unlisted script, registered at runtime
      card.tsx  font.ts         unlisted scripts, injected after activation
      sidepanel/  app/
    features/
      consent/  mode/  providers/  voice/
      drafting/ research/  usage/  privacy-data/
      in-page/                  the only folder that knows LinkedIn
        domain/                 PageAdapter interface, PostContext
        infrastructure/linkedin/  detectors, reader, composer, version
        ui/                     trigger, card frame, card
    shared/
      ui/                       shadcn components and Luddy compositions
      messaging/                Zod contracts, ports, sender checks
      storage/                  typed repositories, vault, migrations
      net/                      guarded fetch, SSE and NDJSON readers
      i18n/en.ts  config/  lib/
  tests/
    fixtures/linkedin/v1/       synthetic pages, no real posts or names
    mock-provider/              loopback server for all provider formats and Tavily
    contract/  injection/  e2e/
```
Each feature uses only the layers it needs from `ui → application → domain → infrastructure`. Domain code imports no React and no `chrome.*`. ESLint `no-restricted-imports` enforces three rules: only `in-page/infrastructure/linkedin` contains LinkedIn selectors, only `shared/net` calls `fetch` to a provider, and only the service worker imports the vault.

## 6. Data model
There is no server database. Everything that lasts is in one extension-origin IndexedDB database named `luddy`. Everything for the browser session is in `storage.session`. **`storage.local` and `storage.sync` are not used**, because a content script can read and change them: in Chrome 116 a test script restored a withdrawn consent record there, while IndexedDB stayed intact [L7]. Only the service worker reads or writes either store. Luddy's own pages ask it by message and receive a content-free `state.changed` signal.

Every stored record has a `schemaVersion` and a Zod schema, and passes through one repository. An unreadable record is reported, never guessed.

| Entity | Key fields | Store |
|---|---|---|
| `Settings` | mode, activeProviderId, searchSource (`native`, a search service ID, `none`), searchNoticeAcceptedFor | IndexedDB, store `state` |
| `ProviderConfig` (one per type) | type, model, baseUrl, jsonMode, lastTestedAt | IndexedDB, store `state` |
| `Consent` | version, agreedAt | IndexedDB, store `state` |
| `Activation` | installedAt, activatedWithin24h (`yes`, `no`, `unset`) | IndexedDB, store `state` |
| `UsageCount` | date, event, providerType, outcome, count | IndexedDB, store `state` |
| `SecretRecord` | id (`provider:openai`, `search:tavily`), **origin the key may be sent to**, keyMode (`stored`, `session`), last4, iv, ciphertext (none for session keys). ID, origin and keyMode are authenticated together with the ciphertext | IndexedDB, store `vault` |
| `VoiceRecord` | iv, ciphertext of tone, expertise, language, phrases, samples | IndexedDB, store `vault` |
| `VaultKey` | non-extractable AES-GCM 256 `CryptoKey` | IndexedDB, store `vault` |
| `SessionSecret` | key for "Forget when Chrome closes", with its origin | `storage.session` |
| `Workspace` | per tab: source text, drafts, research result; at most 20, oldest removed first | `storage.session` |
| `DraftIntent` | FR-27: intentId, tabId, researchId, claimIds, includeLinks. Used once | `storage.session` |
| `Diagnostics` | last 50: time, request ID, provider type, error code, HTTP status, duration | `storage.session` |

Indexes: N/A — every store is read by key and holds tens of records. Usage counts older than 90 days are removed; the activation flag is kept.

| Data | Classification (public/internal/personal/sensitive) | Storage | Encryption | Retention |
|---|---|---|---|---|
| Provider and Tavily keys | sensitive | IndexedDB, or `storage.session` if the user chose that | AES-GCM 256 at rest; TLS in transit. Session keys are in memory only | Until deleted, or until Chrome closes |
| Voice profile | personal | IndexedDB | AES-GCM 256 at rest; TLS in transit | Until deleted |
| Post text, comments, pasted text | personal (third parties) | `storage.session`, which Chrome keeps in memory and does not write to disk [D3] | Not on disk; TLS in transit, except loopback | Until Chrome closes, or sooner if discarded |
| Drafts, claims, verdicts | personal | `storage.session` | As above | As above |
| Search queries | personal (may contain details from the post) | Not stored separately | TLS | Length of the request on this device; the search service has its own terms (§10) |
| Provider and app settings, endpoint | internal | IndexedDB | None; holds no secret. Out of reach of page scripts | Until deleted |
| Consent record | personal | IndexedDB | None. Out of reach of page scripts | Until deleted |
| Install time, activation flag, usage counts | internal | IndexedDB | None; no content | Until deleted; counts 90 days |
| Extension code, tokens, fixtures | public | Package and repository | N/A | N/A |

What the encryption does and does not protect is stated in ADR-0003. "Encrypted" must never be presented as protection against malware.

**Copies held by others.** Requests to OpenAI and Gemini set `store: false`, because both store responses by default [D11, D14]. OpenAI still keeps abuse-monitoring logs for up to 30 days by default [D13]. Providers' own terms apply after sending.

**View and delete (completes FR-25)**

| ST5 row | What is deleted |
|---|---|
| AI keys, one per provider | `SecretRecord` and `SessionSecret` for that provider |
| Search key | The Tavily `SecretRecord` or `SessionSecret`; search source becomes `none` |
| Provider and app settings | `Settings` and every `ProviderConfig`: active provider, model, endpoint, mode, search choice. In-page scripts are unregistered. Keys stay, as their own rows |
| Voice profile | `VoiceRecord` |
| Consent | `Consent` and `searchNoticeAcceptedFor`. Luddy turns off at once |
| Usage counts | All `UsageCount` |
| Activation flag | `activatedWithin24h` becomes `unset` and stays so |
| Install time | `installedAt`. An unset flag can then no longer be worked out |
| Delete everything | Stop jobs, remove in-page UI, unregister scripts, clear `storage.session`, delete the `luddy` database, give up every optional host permission, open OB1. Nothing is written again until the user agrees |

## 7. API surface
N/A as an HTTP API — Luddy exposes none. `standards/api-design.md` is applied to its internal contract, which is the message schema. **Contract location:** `src/shared/messaging/contracts.ts` (Zod), written before the features that use it. Provider request and response schemas sit beside each adapter.

### 7.1 Internal messages
Two channels: one-shot messages for quick actions, and a port named `job` for anything that calls a provider.

```ts
type JobRequest = { v: 1; requestId: string; destinationId: string } & (
  | { kind: 'draft'; task: 'comment' | 'reply'; source: PostContext; intentId?: string }  // FR-27
  | { kind: 'adjust'; draftId: string; text: string; change: Change; source: PostContext }
  | { kind: 'research'; source: PostContext; mode: 'search' | 'claims-only' }
  | { kind: 'check-claim'; researchId: string; claimId: string }
  | { kind: 'test'; target: ProviderType | SearchServiceId });   // app page only

type JobEvent = { v: 1; requestId: string } & (
  | { type: 'heartbeat' }
  | { type: 'progress'; step: Step; done?: number; total?: number }
  | { type: 'summary'; summary: string; opinions: string[]; claimCount: number }  // research, FR-11
  | { type: 'claim'; claim: CheckedClaim }                // research, one at a time
  | { type: 'result'; result: JobResult }
  | { type: 'error'; error: AppError });

type ResearchResult = {
  summary: string;                                         // 2 to 4 neutral sentences
  opinions: string[];
  claims: CheckedClaim[];                                  // up to 5; may be empty
  inputShortened: boolean };

type AppError = { code: 'E1' | /* … */ 'E13' | 'policy'; reason: string; provider?: ProviderType };
```

| Message | Allowed senders | Notes |
|---|---|---|
| `job` port: draft, adjust | Page, panel | Disconnecting cancels the job |
| `job` port: research, check-claim | Panel | Research has one surface: the side panel (FR-11) |
| `job` port: test | App page | |
| `page.view-state` | Page | Returns provider label, model, destination text and draft limits. Never keys, endpoints' paths or voice. Includes the text budget (§7.4), so the shortening notice appears before sending |
| `panel.draft-from-findings` | Panel | FR-27. Carries researchId, claimIds and includeLinks. The worker checks them (below) and stores a `DraftIntent` |
| `page.activate` | Page | Injects the card and font scripts |
| `page.research` | Page | Opens the side panel with the post filled in. Sends nothing |
| `page.open-setup` | Page | Opens a fixed app page route |
| `secret.set`, `secret.delete` | App page | Write-only. No message returns a key |
| `settings.*`, `voice.*`, `data.*`, `consent.*`, `mode.*` | App page; panel may read public parts | |

Rules, all enforced in one place before a handler runs:
1. `sender.id` is Luddy's own ID. A page sender must be the top frame of `https://www.linkedin.com`, on a supported path. An extension sender must have Luddy's own origin. `externally_connectable` is not declared for any site or extension.
2. The payload passes a strict Zod schema with length limits. Unknown keys are rejected.
3. Consent exists and the mode allows the action.
4. A page message never contains a URL, provider, model or prompt. It carries text and a task name only.
5. `destinationId` identifies the provider, model, endpoint and search source that the user was shown. If settings have changed since, the job stops before sending and the screen updates (FR-20).
6. At most one job per tab and two in total. Page-started jobs are limited to 10 a minute.

**Draft from findings (FR-27).** The panel sends IDs, not text. The worker accepts them only if:
- the research result is in this tab's workspace and belongs to the same source text;
- there are 1 to 5 different claim IDs, and each claim has at least one registered source;
- the intent has not been used and belongs to the tab that asks for the draft.

The worker then loads the claims, reasons and sources itself and passes only those to the drafting call, as marked data. When "Include source links" is on, code adds the addresses from the registry. The model never writes them. The in-page card receives only an `intentId`. An invalid request is rejected with `policy`.

### 7.2 Lifetime, time limits and cancelling
Chrome stops a service worker after 30 seconds of inactivity, or when a `fetch` takes more than 30 seconds to answer [D1]. This was reproduced: a slow request was dropped at about 30 seconds in Chrome 116 and 159, and a 100-second wait completed with a 20-second heartbeat in both [L3]. A full 240-second job also completed in both, as one 240-second wait and as two 120-second calls [L8]. Chrome's documented limit for one request is 5 minutes [D1], so 240 s is the ceiling for a job.

| Limit | Value |
|---|---|
| Heartbeat on an open job port | Every 20 s, only while a job runs |
| Draft or adjust, cloud | 60 s |
| Draft or adjust, loopback | 120 s |
| Each provider or search call in research | 120 s |
| Whole research job | 240 s. Finished claims are kept and the rest show "Not checked" |
| Connection test | 60 s cloud, 120 s loopback |

- One `AbortController` per job joins user cancel, port disconnect, consent withdrawal, mode change and the time limit. `AbortSignal.any` exists in Chrome 116 [L6].
- Providers are called with streaming on, so a stalled answer is noticed and cancelling is quick. Partial text is never shown. The full answer is validated first (FR-4).
- If the worker stops anyway, the port closes and the screen shows E9 with "Try again". The source text and earlier drafts are in `storage.session`.
- There are no automatic retries (FR-23). A research job makes several different calls, but never repeats one.

### 7.3 Provider and search interface
```ts
interface ModelProvider {
  capabilities: { nativeSearch: boolean; jsonMode: 'schema' | 'object' | 'prompt' };
  generate(req: GenerateRequest, ctx: CallContext): Promise<GenerateResult>;  // text + stop reason
  test(ctx: CallContext): Promise<TestResult>;
  listModels?(ctx: CallContext): Promise<ModelInfo[]>;                        // Ollama
}
interface EvidenceSource {
  search(claim: ClaimQuery, ctx: CallContext): Promise<Evidence>;             // sources + excerpts
}
```

| Provider | Endpoint and auth | Structured output | Search | Notes |
|---|---|---|---|---|
| OpenAI | `POST https://api.openai.com/v1/responses`, bearer key | `text.format` JSON schema | `web_search` tool, with `include: ["web_search_call.action.sources"]` | `store: false` [D11, D12] |
| Anthropic | `POST https://api.anthropic.com/v1/messages`, `x-api-key`, `anthropic-version: 2026-10-21` | `output_config.format` | `web_search_20250305` with `max_uses: 2`. This is the basic version: later versions run code execution by default, which Luddy does not need [D10] | Needs `anthropic-dangerous-direct-browser-access: true`; a blocked organisation returns 401 with a message starting "CORS requests are not allowed" [D8] → E8 |
| Gemini | `POST https://generativelanguage.googleapis.com/v1beta/interactions`, `x-goog-api-key` | `response_format` with a schema | Tavily only (PRD Q2) | `store: false` [D14]. Release blocked by Q7 |
| OpenAI-compatible | `POST {base}/chat/completions`, optional bearer key | Found by the connection test: schema, then object, then prompt only | Tavily only | Minimum set: chat completions, streaming, `model`, `messages`, `max_tokens` |
| Ollama | `POST http://127.0.0.1:11434/api/chat`; models from `GET /api/tags` | `format` with a schema; prompt only for cloud models, which do not support it [D17] | Tavily only | Sets `num_ctx` to 8,192 or the model's own maximum from `POST /api/show`, if smaller. Sends `truncate: false` and `shift: false`, so Ollama reports an error instead of silently cutting the text [D24]. See §7.4 |
| Tavily | `POST https://api.tavily.com/search`, bearer key | N/A | `search_depth: basic`, `max_results: 5`, `include_answer: false` | The connection test uses `GET /usage`, not a search [D19] |

**Suggested models** are editable text and are checked before each release: OpenAI `gpt-6.2-sol`, Anthropic `claude-opus-5-6`, Gemini `gemini-4-carbon`. No claim is made about their quality for Luddy. No fallback model is configured, because the destination line must name the model that is used.

**Error mapping**

| Code | OpenAI | Anthropic | Gemini | Ollama | Tavily |
|---|---|---|---|---|---|
| E1 invalid key | 401 | 401 `authentication_error`, 403 | 401, 403, 400 naming the key | 401 (cloud model) | 401 |
| E2 unknown model | 404 `model_not_found` | 404 | 404 | 404 | – |
| E3 quota or credit | 429 with a balance, spend or usage-limit code | 402, or 429 with a spend-cap code | 402 | 402 | 432, 433 |
| E4 timeout | Luddy's limit | same | same | same | same |
| E5 offline | `navigator.onLine` is false (not used for loopback) | same | same | – | same |
| E6 unavailable | 5xx, or the connection fails | 5xx, 529 | 5xx | 5xx | 5xx |
| E7 rate limit | Other 429 | Other 429 | 429 | 429 | 429 |
| E8 browser refused | – | 401 with the CORS message | – | – | – |
| E9 unusable | Invalid JSON, cut off, or fails Luddy's schema | same, and `schema_enforcement_failed` | same | same, or a stream without `done: true` | Fails the schema |
| E10 declined | Refusal | `stop_reason: refusal` | Blocked | – | – |
| E11 unreachable | – | – | – | Connection fails | – |
| E12 origin blocked | – | – | – | `GET /api/tags` works, `POST` returns 403, and the model is not a cloud model | – |
| E13 no access | `permissions.contains` is false before the call, for any provider | same | same | same | same |

OpenAI-compatible endpoints use the generic HTTP part of the OpenAI column. Raw provider text is never shown. E12 works because Chrome sends the `Origin` header on Luddy's `POST` but not on its `GET` [L4]; Ollama itself was not available to confirm it.

**Ollama and "on this device" (FR-20).** A model is a cloud model if `/api/tags` gives it a `remote_host` or `remote_model` [D16], or its tag is `cloud` or ends in `-cloud`. It is "on this device" only if the endpoint is loopback, the model is in the list and neither sign is present. Anything else uses line DL12. This is re-checked before each job.

**OpenAI-compatible endpoints on loopback (FR-20).** An address such as `http://localhost:11434/v1` can be the same Ollama server, with the same cloud models. Before the connection test and before each job, Luddy sends `GET /api/tags` to that origin, without a key:
- **It answers as Ollama:** the test or job stops before any text is sent. The user is pointed to the Ollama option, which has cloud model detection and a set context size.
- **It does not:** Luddy cannot know whether the local server forwards text elsewhere. The line uses the DL12 wording with the host and port: "Sends to (host and port), (model). Luddy cannot confirm that it stays on this device." The "Stays on this device" line (DL8) is not used for this provider type.

**Origin fix (FR-21).** The app page shows `OLLAMA_ORIGINS=chrome-extension://<Luddy's ID>` from `chrome.runtime.id`. Steps: macOS `launchctl setenv`; Linux `systemctl edit ollama.service`, `Environment=` under `[Service]`, then reload and restart; Windows user environment variables. An existing value is extended, separated by a comma. Then restart Ollama [D15].

### 7.4 Limits
These fill in "(limit)" in the UX specification. All are assumptions, kept as named constants.

| Item | Limit |
|---|---|
| Post text plus comments sent | 12,000 characters. The post comes first, then the target comment, then the nearest comments |
| One comment; number of comments | 1,500 characters; 20 |
| Selected or pasted text accepted | 50,000 characters in the field; the first 12,000 are sent, with the "Only part of the text" notice |
| Draft | 1,250 characters, assumed to be LinkedIn's comment limit |
| Writing sample | 2,000 characters each, 3 samples |
| Expertise; phrases to avoid | 500 characters; 20 phrases of 80 characters |
| Claims; sources per claim; search query | 5; 5; 200 characters |
| Provider response body | 2 MB |

**Text budget for local models.** The character limits above can exceed a small context window, mostly for writing systems that use about one token per character. Before sending to a loopback model, Luddy works out a budget:

`tokens for text = context size - 2,048 for the answer - instructions, schema and voice settings`

- Tokens are estimated as UTF-8 bytes divided by 3. This is an estimate, not a count. With a context of 8,192 and 1,000 tokens of instructions, about 15,000 English letters or 5,000 Chinese characters fit.
- What does not fit is left out in this order: writing samples from the last to the first, then the comments furthest from the target, then the end of the post. The target comment and a draft being adjusted are never cut. If those alone do not fit, nothing is sent.
- If post or comment text is left out, the notice from ux-spec SP1 appears **before sending**, in IP2, SP1 and SP2: "Only part of the text will be used. It is longer than this model can take. The first part will be sent."
- In research, evidence excerpts are shortened to fit the comparison step.
- If the estimate was too low, Ollama returns an error because of `truncate: false`. The screen shows E9, and no draft or verdict is based on cut text.
- OpenAI-compatible servers on loopback have no standard way to report or set the context size. Luddy assumes 8,192. A server with less may still cut text without saying so; setup must state this.

## 8. Cross-cutting concerns
- **AuthN/AuthZ:** no user accounts. The policy enforcement point is the worker's message gate (§7.1): sender, consent, mode, destination. Deny by default. Allowed and denied cases are both tested.
- **Permissions:** `storage`, `sidePanel`, `contextMenus`, `scripting`. No required host access. Hosts are optional and requested one at a time from a click. Details in ADR-0004.
- **Prompt injection and output:** page text, search results and model output are data. Drafting calls have no tools. The search step sees one claim and never the voice profile. Output is validated and rendered as text. Details in ADR-0006 and threat model T7 to T11.
- **Error handling & logging:** typed `AppError` codes map to one message each (ux-spec §6.2). Every job has a random `requestId` as its correlation ID. The logger accepts an allow-list of fields only: event, code, provider type, status, duration. It cannot be given text. Production builds write no console output.
- **Observability:** no telemetry (NFR-9), so there are no remote dashboards or alerts. Local signals are the usage counts on ST5 and the last 50 content-free diagnostic entries in `storage.session`, readable from Chrome's extension developer tools and described in the runbook. In beta the signals are exported summaries, tester reports and Chrome Web Store install totals. Alert rule: any reported account restriction, or a failure rate of 5% or more in received summaries, pauses the rollout.
- **Configuration & secrets:** the product has no secrets of its own. User keys are handled as in ADR-0003. Build modes are validated by a schema when the build starts. `.env.example` lists names only; the MVP needs none. gitleaks runs in CI. A Chrome Web Store credential, if used later, lives in the CI secret store.
- **i18n/l10n:** strings in `src/shared/i18n/en.ts`, manifest strings in `_locales/en`. `Intl` for dates and numbers. `dir="auto"` on drafts, quotes and claims.
- **Content security policy (extension pages and worker):**
  ```
  default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self';
  connect-src 'self' https: http://localhost:* http://127.0.0.1:*; base-uri 'none'; form-action 'none';
  frame-ancestors 'none'; object-src 'none'
  ```
  Inline styles are allowed because Radix adds style elements at runtime; scripts are not. `https:` stays open because the user may enter any HTTPS endpoint; the guarded fetch narrows it to the active one. The policy was tested in both Chrome versions [L5]. IPv6 loopback (`[::1]`) failed under it, so endpoints must use `localhost` or `127.0.0.1`.
- **State:** React state plus a small hook that listens for `state.changed` and asks the worker again. No TanStack Query, because there is no server state to cache.
- **Performance budgets** (gzipped, from `standards/performance.md`, adjusted):

| Item | Budget | Basis |
|---|---|---|
| Trigger script on LinkedIn before a click | ≤ 25 KB, hard limit 60 KB (NFR-1) | No React, no font |
| Trigger work on the fixture feed | No task > 50 ms; CLS < 0.01 | NFR-1; work runs in idle slices |
| Card script, after a click | ≤ 150 KB | Spike with one Radix component: 89 KB [L6] |
| Font script, after a click | ≤ 200 KB | Three Inter subsets, 144 KB as WOFF2. Read from the package, not the network |
| Side panel, app page | JS ≤ 300 KB and CSS ≤ 50 KB each | NFR-2. Spike panel: 122 KB JS, 5 KB CSS |
| Service worker | ≤ 120 KB | Spike with Zod: 23 KB |
| Loading state after activation | ≤ 200 ms | NFR-2. The trigger script draws the frame before the card loads |
| Luddy's own overhead per request | p95 ≤ 300 ms over 50 mock runs | NFR-3 |
| Extension pages | LCP < 2.5 s, FCP < 1.5 s, CLS < 0.1, INP < 200 ms, TBT < 200 ms | NFR-2 and `standards/performance.md` §1. Measured in Playwright with `PerformanceObserver`. TBT is the time above 50 ms of each long task between FCP and 5 s after load |
| Lighthouse performance, app page and side panel page | ≥ 90 | NFR-2. Lighthouse 13.8.0 in CI. Its source allows `chrome-extension:` addresses [D25], but this has not been run. If it fails there, the same built page is served on loopback with a stand-in for `chrome.*` |
| LinkedIn page with Luddy: FCP, LCP, TBT, Lighthouse | No target | N/A — LinkedIn's own page decides these. Luddy's share is covered by the first three rows |

  size-limit enforces the file sizes in CI. Backend latency, database and load-test rules: N/A — Luddy has no backend.

## 9. Environments & deployment
| Env | Purpose | URL | Deploy trigger | Data |
|---|---|---|---|---|
| local | Development with `pnpm dev`: a Chromium profile with the extension, a synthetic LinkedIn page and the mock provider | Fixture and mock servers on `127.0.0.1` | – | Seeded: synthetic posts and a mock OpenAI-compatible provider, so no key or model is needed |
| test (CI) | Lint, types, unit, contract, end-to-end | N/A | Every pull request | Synthetic |
| staging | Beta build: unpacked, then an unlisted store item | Chrome Web Store, unlisted | Manual, after merge to main and the release check (R1 and R6 needed) | Synthetic for checks. Testers' use involves real posts, which is why R6 blocks beta |
| production | Public listing | Chrome Web Store, public | Manual approval by the project owner | Real, on users' devices only |

**Test architecture (offline)**

| Layer | Tool | Covers |
|---|---|---|
| Unit | Vitest, jsdom, Testing Library | Domain rules, prompts, validation, error mapping, repositories |
| Contract | Vitest against the mock server | One shared suite for all providers and both search routes: success, bad JSON, refusal, each error code, slow first byte, broken stream, cancel |
| Injection | Vitest | At least 30 hostile posts, pages and model outputs, with assertions on requests and rendered output |
| Adapter | Vitest and Playwright on fixtures | Feed, single post, nested comments, open and closed composers, truncated text, changed markup, messaging page, messaging overlay, focus-trapping dialog, right-to-left text |
| End-to-end | Playwright 1.66 with `launchPersistentContext` and the unpacked extension | J1 to J5 in both modes, consent, deletion, axe, screenshots |

- **Network guard.** Browsers start with `--host-resolver-rules` that map `www.linkedin.com` to the local fixture server and every other name to "not found". A real host was confirmed unreachable this way [L1]. In Vitest, `fetch` throws for any host except loopback. The mock server's request log is compared with the expected calls.
- **The `e2e` build** differs from production in two ways: host access is granted in the manifest, because a test cannot click Chrome's permission prompt, and the shadow root is open so axe can reach it. A separate test loads the production build and checks the closed root and the exact manifest. The prompt itself is checked by hand in QA.
- **The right-click menu** is native and Playwright cannot click it. The handler is unit-tested with recorded click data. The probe used for [L1] becomes `scripts/probe-context-menu` and runs before each release.
- **Browsers in CI:** Chrome for Testing 116, and Playwright's current Chromium in new headless mode. Branded Chrome is a manual smoke test, as is Edge.

**CI pipeline:** format, lint, types, unit and contract tests with coverage, build, size-limit, manifest snapshot, token contrast, end-to-end, gitleaks, `pnpm audit`. Actions are pinned to commit SHAs with read-only permissions. The lock file is committed, and `minimumReleaseAge` is set to 7 days in the pnpm settings.

**Release check (fails closed).** `pnpm check:release --channel beta|public` reads `release/policy.json` and refuses to package if a required entry is missing, incomplete or not approved. Each entry has: name of the person, date, decision (`approved` or `rejected`), channels covered, and a reference to the evidence. Entries do not expire; the project owner reviews them when the terms concerned change.

| Entry | Needed for | Effect if missing |
|---|---|---|
| R1 LinkedIn account restriction accepted | Beta and public | No package is built |
| R6 legal basis for third-party data, and data processing terms for each AI provider and search service in the build | **Beta and public** | No package is built. Until then, development, demos and provider checks use synthetic text only |
| Q7 Gemini terms settled | Any release with Gemini | Gemini is left out of the build |
| Q8 search service terms settled (§10) | Any release with Tavily, or with a replacement | The service is left out. **Only OpenAI and Anthropic users then get verdicts** (decision S1 in §10) |
| C1 LinkedIn markup calibrated (§10) | Any release with in-page mode | In-page mode is left out. Side-panel-only remains |

**What this check is not.** Only the project owner may fill in the file, but that is a rule, not a technical barrier. Anyone who can change the repository can edit the file or build without the script. The check prevents a release by mistake, not on purpose. Two controls make it stronger and must be set up by the owner: required owner review for `release/` in the repository, and a store account that only the owner can publish from. Neither the file nor the script exists yet.

**Rollback.** A store release is replaced by the previous code under a higher version number, then reviewed by the store again. Stored data must therefore stay readable by the previous version: migrations only add fields. In the meantime users can switch to side-panel-only mode. There is no remote switch-off, because that would need a server. The deployment stage checks whether the store's own rollback feature is usable.

## 10. Risks & technical debt
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **R1. LinkedIn restricts a user's account. Open, not accepted by anyone. Blocks beta and public release** | M | H | Side-panel-only mode with no site access; one post per click; no automation; no LinkedIn endpoints; disclosure before use; release check. Residual: high |
| **R6. Legal basis and data processing terms for sending third-party data. Open. Blocks beta and public release** | M | H | On request only; names in page details replaced by roles; `store: false`; messaging excluded; local model option; release check; synthetic text only until settled. Needs legal advice. Provider terms on personal data were not reviewed here |
| **Q7. Gemini's terms: "for professional or business purposes, not for consumer use" [D20]. Open. Blocks Gemini in any release** | M | H | Built and tested with mocks; left out of release builds until settled |
| **Q8 (new). Tavily's terms (4 May 2026) allow use "solely for Customer's internal business purposes", forbid sharing the key with a third party, and grant Tavily a broad, perpetual licence over submitted queries [D18]. Open. Blocks Tavily in any release. Effect on scope: decision S1 below** | M | H | Each user has their own account and key; queries hold one claim and ask for no private people's names; `include_answer: false`; left out of release builds until settled. The first-search notice should also say that Tavily may keep and use queries |
| **C1 (new). LinkedIn's real markup has not been seen. Fixtures are synthetic. Blocks in-page mode in any release, not implementation** | H | H | Adapter with several independent signals; no control when unsure. After accepting R1, the project owner saves a page by hand and runs `scripts/sanitize-fixture`, which keeps structure and removes text. The adapter is then adjusted |
| R3. The store rejects or removes Luddy | M | H | Narrow manifest, in-product consent, no remote code, privacy policy, justification for the optional `https://*/*` (ADR-0004) |
| R7. Key theft from the device | L | H | ADR-0003. Malware and an unlocked profile are not covered, and the interface says so |
| R10. Prompt injection changes a draft or verdict | M | M | ADR-0006, SR-10 to SR-14. It cannot trigger an action. A misleading draft or verdict is still possible, so the user reviews both |
| R12. Provider APIs change | M | M | One adapter each; schemas; suggested models checked before release. Adapters were written against documentation and have made no real call |
| Users on side-panel-only mode select text from LinkedIn's floating message window while on the feed. The page address is then the feed, so Luddy cannot tell | M | M | Non-dismissible note (ux-spec §6.4). In in-page mode the adapter ignores message windows |
| A page script changes consent, mode or provider through `storage.local`, which Chrome 116 cannot protect [L7] | L | H | Nothing is stored there (§6). SR-26 and a Chrome 116 test (threat T24). Residual: low |
| Chrome clears extension data when the disk is nearly full | L | L | The app page asks for persistent storage with `navigator.storage.persist()`. If data is lost, consent is missing, so Luddy is off and asks again [D26] |
| LinkedIn's page can observe key presses in the card through its own listeners | L | L | A limit of any in-page interface (threat model T5). Page scripts cannot read the shadow root. The side panel avoids the problem |
| WXT is below version 1.0 | L | M | It only builds the package. Runtime code uses `chrome.*` directly, so plain Vite can replace it |
| Debt: ESLint 9 and TypeScript 6 are behind the latest major versions | H | L | Upgrade when the lint plugins declare support |

### Scope decision S1 for the project owner: evidence search without Tavily
**The default, until someone decides otherwise, removes part of a Must requirement.** Tavily is the only search route for three of the five provider types: Gemini, OpenAI-compatible endpoints and Ollama. That includes every local model. While Q8 is open, a release leaves Tavily out, so:
- OpenAI and Anthropic users get verdicts through native search.
- Everyone else gets a summary, a list of claims marked "Not verified" and suggested queries. They get **no fact-check verdicts**.
- The most private setup, a local model, has no fact-checking at all.
- FR-14 ("the user's Tavily key with any provider") and journey J3 are only partly met.

This is a product scope change that needs the owner. It is not decided here.

| Option | What it gives | Cost and open points |
|---|---|---|
| A. Settle Tavily's terms, for example by asking Tavily in writing whether individuals may use their own key in Luddy | FR-14 as approved. 1,000 free credits a month [D19] | Time and legal advice. The perpetual licence over queries stays and must be disclosed |
| B. Replace Tavily with Brave Search API | Search for every provider type. The licence over queries lasts only for the term of the agreement and is limited to providing the service. Query records are kept for at most 90 days [D23] | $5 per 1,000 requests with $5 of credit a month; a payment card is needed. **Its terms also need checking:** the licence is for integrating the API with applications the customer itself offers, end users must be bound by a written agreement, and results may not be stored except briefly. Whether a user's own key inside Luddy fits is unclear. Needs a PRD change (FR-14 and A5 name Tavily) and new wording in the design |
| C. Release with verdicts for OpenAI and Anthropic only | No dependency on a search service | FR-14 must be narrowed in the PRD. The store listing must not promise fact-checking for every provider |
| D. Hold the release until A or B is done | FR-14 complete | Delay |

**Implementation can start whichever way this goes.** `EvidenceSource` hides the service. Each service is one adapter plus a description: ID, label, origin, key test, pricing link and data notice. Screens, settings, deletion and destination lines read that description, and a build includes a list of zero or more services. Tavily is built and tested with mocks. For Brave, the adapter would send `POST https://api.search.brave.com/res/v1/web/search` with `X-Subscription-Token`, and map 402 and `QUOTA_LIMITED` to E3 and `RATE_LIMITED` to E7 [D23]. No Brave adapter is built unless the owner chooses it.

**What the interface shows in a build without a search service**

| Place | Content |
|---|---|
| ST2 | Two options: "Your AI provider's own search" and "No search: list claims only". No key form. With Gemini, a custom endpoint or Ollama, the first is unavailable with the existing reason "Only OpenAI and Anthropic include search in Luddy.", and the Empty text applies |
| SP2 with OpenAI or Anthropic | Unchanged |
| SP2 with any other provider | The claims-only state: summary, claims marked "Not verified", suggested queries. The action "Add a search source" would lead nowhere, so it is replaced by "Switch provider", which opens ST1 |
| Destination line | The "No web search: claims only" lines: DL3, DL4, DL6 or DL9 |
| ST1 provider choice | States before setup that this provider lists claims but does not check them |
| ST5 | No search key row |

**Assumptions for the project owner to confirm**

| ID | Assumption |
|---|---|
| AR1 | Research time limit: 120 s is applied to each call and 240 s to the whole job (NFR-3 can be read either way) |
| AR2 | A research request makes up to 11 model calls with native search: 1 that returns the summary, opinions and claims, then up to 5 searches and 5 comparisons. With a search service it makes up to 6 model calls and 5 searches. Claims-only needs 1 call. The background summary (FR-11) comes from the first call, so it adds none. Anthropic may run up to 2 searches within one call, and OpenAI may run several; both can charge for each. This is one user action, and nothing is repeated |
| AR3 | Chrome asks for access to each cloud provider when the user first tests it. This adds one prompt during setup and avoids an install-time warning |
| AR4 | The limits in §7.4 |
| AR5 | LinkedIn's messaging addresses start with `/messaging`; `/sales/inbox` and `/talent/inbox` are treated the same way |

## 11. Conflicts and gaps resolved
The approved documents were not edited. The specification stage should use these resolutions.

| Item | Resolution |
|---|---|
| **FR-24 with FR-17: messaging pages in side-panel-only mode** | Chrome supplies `pageUrl` to the right-click handler **without any host permission**. Tested in Chrome 116 and 159, including after in-page navigation [L1]. So "Use selection in Luddy" refuses text from messaging pages in both modes. If `pageUrl` were ever missing, the text is loaded with the note, as ux-spec §9 says |
| **"Inactive" on messaging pages (FR-24)** | Luddy (1) adds no element, (2) reads nothing from the page, (3) discards a selection whose page address is a messaging page without storing or sending it, and (4) in in-page mode, disables sending in the side panel while the active tab is a messaging page |
| **Pasted text (FR-24)** | Pasted text has no page address, so FR-24 does not apply to it. It is accepted, with the note in ux-spec §6.4 always visible. The same limit applies to text selected in LinkedIn's floating message window in side-panel-only mode |
| **FR-25 data list** | Extended with install time, provider and app settings, mode and search key. Exact deletions are in §6 |
| **Tavily key (FR-14, FR-19)** | ST2 enters, tests and removes it. The test is `GET /usage`, which is documented as a usage query. Storage choices are the same as for AI keys. Removing it sets the search source to "none" |
| **FR-11 surface** | The side panel, in both modes |
| **FR-19 with ux-spec E13** | E13 is described there for custom endpoints. It now applies to every provider and Tavily, because all hosts are optional. The wording already fits |
| **FR-23 "one request" with research** | One user action starts one job with several different calls. No call is repeated automatically |
| **A2/IP2: "Research this post" and focus** | `sidePanel.open()` works when the worker handles the click message at once, before any waiting. Tested in both versions [L2] |
| **Design handover: `@property` in a shadow root** | Confirmed: Tailwind's `shadow-md` computed to `none` [L6]. The token build adds explicit defaults for `--tw-*` variables in the in-page CSS, with a test |
| **Design handover: font under LinkedIn's policy** | A font created from bytes loads under `font-src 'none'`; one loaded by URL does not [L2]. The bytes are in the font script |
| **IP2 order, SP2 note, SP1 Partial (design gate finding 1)** | The destination line goes directly above the sending button (ux-spec §6.3). The text note shows in SP1 Partial and in SP2 |
| **R6: difference from the PRD** | PRD §9 asks for confirmation "before public release". Beta testers would already send real posts to providers, and `standards/security.md` §9 forbids that without a recorded legal basis and data processing agreement. R6 therefore also blocks beta. This is stricter than the PRD and changes no feature |
| **FR-14 without Tavily** | Not resolved here. It is scope decision S1 in §10. The specification should cover builds with and without a search service |
| **"Try again" and "Check this claim" (design gate finding 3)** | Use **"Check this claim"** on a single claim that was not reached. It starts one new job for that claim. Use **"Try again"** only when the whole request failed (E1–E13), and "Research again" to repeat a finished result. J3 in the specification should use these words |
| **New names and figures in drafts** | ADR-0006 proposed marking them. The design does not describe such marking, so it is **dropped**. FR-5 is met by the drafting rules and by the fill-in gaps in ux-spec IP2. The user's review remains the safeguard against invented facts |
| **Shortened text** | ux-spec has the notice "Only part of the text will be used…" for SP1 only. It also applies to IP2 and SP2. If writing samples are left out, the specification needs one more sentence, for example: "Your writing samples were left out to make room." |
| **DL8 for custom endpoints on this computer** | Replaced by the DL12 wording with host and port, because Luddy cannot confirm where such a server sends text. This is stricter than FR-20 needs. New text is needed for a custom endpoint that is really Ollama, for example: "This address is Ollama. Set it up under Ollama instead." |
| **"Add a search source" in a build without a search service** | Replaced by "Switch provider" (§10, S1) |

## 12. Requirement coverage
| Requirements | Design element |
|---|---|
| FR-1, FR-2, FR-3, FR-10, FR-24 | `in-page` adapter, ADR-0007 |
| FR-4, FR-5, FR-6, FR-22 | `drafting`, `voice`; schema and rules in ADR-0006 |
| FR-7, FR-8, FR-9, FR-28 | Composer insertion with check, card, no code path to LinkedIn's controls, ADR-0007 |
| FR-11 to FR-13, FR-15 | `research`, ADR-0006. The summary comes from the first call |
| FR-14 | `research`, ADR-0006. **Fully met only if a search service ships** (S1 in §10) |
| FR-27 | `panel.draft-from-findings` and `DraftIntent`, §7.1 |
| FR-16, FR-17, FR-18 | `consent`, `mode`, ADR-0004 |
| FR-19, FR-20, FR-21 | `providers`, §7.3, ADR-0005 |
| FR-23 | Jobs, §7.2, ADR-0002 |
| FR-25, FR-26 | `privacy-data`, `usage`, §6. FR-26 builds the file in the app page and saves it with a download link, so no `downloads` permission is needed |

## 13. Evidence
### Local experiments
Run on Chrome for Testing 116.0.5845.96 and 159.0.8154.112 with throwaway extensions outside the project. LinkedIn was not contacted, and all other hosts were blocked.

| ID | Question | Result, the same in both versions unless noted |
|---|---|---|
| L1 | Does `pageUrl` arrive without host access? | Yes, using a real right-click and permissions `contextMenus`, `sidePanel`, `storage`, `scripting` with no origins granted. It follows `history.pushState`. `documentUrlPatterns` works. `sidePanel.open()` works from the handler. Selected text arrives with line breaks turned into spaces; 30,058 characters came through whole. A request to a real host failed |
| L2 | Page integration | Content scripts are denied `storage.session`. `storage.local.setAccessLevel` **does not exist in Chrome 116**, where a content script read `storage.local`; it works in 159. A page click followed by a message opens the side panel. Injected scripts share one isolated world. A page with a strict CSP allows the font from bytes and adopted style sheets. `insertText` works in a plain `contenteditable` and a `textarea`, including Arabic and a line break. The page cannot fetch extension files |
| L3 | Worker lifetime | A `fetch` without an answer was dropped at about 30 s. With a port message or an extension API call every 20 s, a 100 s wait completed |
| L4 | Request headers | With host access, no CORS preflight is sent. `POST` carries `Origin: chrome-extension://<ID>`; `GET` carries none |
| L5 | Production CSP | Loads. Loopback works. Plain HTTP elsewhere is blocked. A redirect fails with `redirect: 'error'` before the second request. `http://[::1]` fails |
| L6 | Pinned stack | Installs, type-checks and builds. Radix, Tailwind and React render in a closed shadow root under a strict CSP. `shadow-md` computes to `none` there |
| L7 | Can a content script change stored consent? | Yes, in `storage.local`. A script on a page changed "withdrawn" consent and the active provider, and the worker read the changed values, in Chrome 116 and 159. In 159 `setAccessLevel` blocked it; Chrome 116 has no such call. The same script could not reach the extension's IndexedDB: it only created a database of the same name for the page's own origin, and the worker's record was unchanged |
| L8 | Does a full 240 s job survive? | Yes: one 240 s wait, and two 120 s calls in a row, each with a port message every 20 s. No debugger was attached to the worker |

**Not verified:** any real provider, Tavily, Brave or Ollama call; Lighthouse on extension pages; Ollama's `truncate` behaviour; LinkedIn's markup, editor and content security policy; Chrome's permission prompt; macOS and Windows; store review.

### Documentation
| ID | Page |
|---|---|
| D1 | Service worker lifecycle: https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle |
| D2 | Cross-origin requests: https://developer.chrome.com/docs/extensions/develop/concepts/network-requests |
| D3 | `chrome.storage`: https://developer.chrome.com/docs/extensions/reference/api/storage |
| D4 | `chrome.sidePanel`: https://developer.chrome.com/docs/extensions/reference/api/sidePanel |
| D5 | `chrome.permissions` and match patterns: https://developer.chrome.com/docs/extensions/reference/api/permissions and https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns |
| D6 | `chrome.contextMenus`, `chrome.scripting`, messaging: https://developer.chrome.com/docs/extensions/reference/api/contextMenus, https://developer.chrome.com/docs/extensions/reference/api/scripting, https://developer.chrome.com/docs/extensions/develop/concepts/messaging |
| D7 | Chrome Web Store policies, Limited Use, user data FAQ and Manifest V3 requirements: https://developer.chrome.com/docs/webstore/program-policies/policies, …/limited-use, …/user-data-faq, …/mv3-requirements |
| D8 | Anthropic authentication, browser requests: https://platform.claude.com/docs/en/manage-claude/authentication |
| D9 | Anthropic structured outputs and schema rules: https://platform.claude.com/docs/en/build-with-claude/structured-outputs and …/structured-outputs/schema-rules |
| D10 | Anthropic web search, errors, streaming, versions: https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool, https://platform.claude.com/docs/en/api/errors, https://platform.claude.com/docs/en/build-with-claude/streaming, https://platform.claude.com/docs/en/api/versioning |
| D11 | OpenAI, create a response (`store` defaults to true): https://developers.openai.com/api/reference/resources/responses/methods/create |
| D12 | OpenAI web search, structured outputs, streaming, error codes: https://developers.openai.com/api/docs/guides/tools-web-search, …/structured-outputs, …/streaming-responses, …/error-codes |
| D13 | OpenAI data controls: https://developers.openai.com/api/docs/guides/your-data |
| D14 | Gemini Interactions API (stores by default; `generateContent` is now "legacy"), structured output, streaming, troubleshooting: https://ai.google.dev/gemini-api/docs/interactions, …/structured-output, …/streaming, …/troubleshooting |
| D15 | Ollama FAQ, origins and server settings: https://docs.ollama.com/faq |
| D16 | Ollama list models, chat, errors: https://docs.ollama.com/api/tags, https://docs.ollama.com/api/chat, https://docs.ollama.com/api/errors |
| D17 | Ollama structured outputs and cloud models: https://docs.ollama.com/capabilities/structured-outputs and https://docs.ollama.com/cloud/models |
| D18 | Tavily terms, last updated 4 May 2026, §2, §3.2, §6.5, §8.2, §9.2: https://www.tavily.com/terms. Acceptable use policy, updated 21 October 2026, searched but not read in full: https://www.tavily.com/acceptable-use-policy |
| D19 | Tavily search, usage and credits: https://docs.tavily.com/documentation/api-reference/endpoint/search, …/endpoint/usage, https://docs.tavily.com/documentation/api-credits |
| D20 | Gemini API terms: https://ai.google.dev/gemini-api/terms |
| D21 | Chrome extension testing in Playwright: https://playwright.dev/docs/chrome-extensions |
| D22 | Chrome extension CSP: https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy |
| D23 | Brave Search API. Terms, updated 1 September 2026: https://api-dashboard.search.brave.com/terms-of-service. Privacy notice, updated 3 November 2026: https://api-dashboard.search.brave.com/documentation/resources/privacy-notice. Pricing: https://api-dashboard.search.brave.com/documentation/pricing. Web search: https://api-dashboard.search.brave.com/documentation/services/web-search. Limits and error codes: https://api-dashboard.search.brave.com/documentation/guides/rate-limiting. Payment card: https://api-dashboard.search.brave.com/documentation/resources/help-feedback |
| D24 | Ollama request fields `truncate` and `shift`, from source code; the published chat page does not list them: https://github.com/ollama/ollama/blob/main/api/types.go. Model details: https://github.com/ollama/ollama/blob/main/docs/api.md. Default context sizes: https://docs.ollama.com/context-length |
| D25 | Lighthouse, allowed address types: https://github.com/GoogleChrome/lighthouse/blob/main/core/lib/url-utils.js |
| D26 | Extension storage, eviction and persistence: https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies |
