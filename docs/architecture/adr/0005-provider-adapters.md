# ADR-0005: Provider adapters

| Field | Value |
|---|---|
| Status | Proposed. Becomes Accepted when the architecture gate passes |
| Date | 2026-12-23 |
| Deciders | Architect role (autopilot). The project owner may overrule |

Labels such as [L1] and [D8] refer to `docs/architecture/architecture.md` §13.

## Context
FR-19 asks for OpenAI, Anthropic, Gemini, OpenAI-compatible endpoints and Ollama. They differ in request format, streaming, structured output, search and errors. FR-23 forbids automatic retries, and NFR-3 needs quick cancelling. The code runs in a service worker.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| **A. Own thin adapters over one guarded `fetch`** | Same errors, limits and cancelling everywhere; small; every outgoing field is visible in tests | We track API changes ourselves |
| B. Official SDKs | Maintained by the vendors; typed | Four packages in the worker; own retry and error behaviour to switch off; the guard must be fitted into each |
| C. Vercel AI SDK 7 | One interface for many providers | Large surface for five calls; hides request details such as storage flags; Ollama and browser use need extra packages |
| D. OpenAI-compatible format for all | One adapter | Loses native search, `store: false` and reliable structured output on some providers |

## Decision
We will use option A. Each provider is one file that builds a request, reads its stream and maps its errors, behind `ModelProvider` (architecture §7.3). A shared contract suite runs against all of them.

- **Guarded fetch.** HTTPS, or HTTP on `localhost` and `127.0.0.1`. The origin must equal the active destination. Redirects are refused, cookies are omitted, and the body is limited to 2 MB.
- **Structured output** uses the provider's own schema feature where it exists. The result is always checked again with Zod, because providers do not enforce every rule, such as text length [D9]. The answer is never repaired by a second call.
- **Storage flags:** `store: false` for OpenAI and Gemini [D11, D14].
- **Gemini** uses the Interactions API, which its documentation recommends; `generateContent` is called legacy [D14].
- **Anthropic** needs a header that allows direct browser use [D8]. Its warning concerns keys exposed to website visitors. Here the key belongs to the user and stays in the worker.
- **Ollama** uses its native API for model lists, context size and cloud model detection. Luddy does not alter the `Origin` header to avoid its check; the user allows Luddy's exact ID.
- **Local context size.** Luddy fits the text to the model's context and tells the user before sending if some is left out. Ollama requests set `truncate: false`, so nothing is cut silently (architecture §7.4).
- **OpenAI-compatible on loopback.** If the address answers as Ollama, it is refused and the user is sent to the Ollama option. Any other local server is shown as "cannot confirm that it stays on this device", because it may forward text.
- **Adding a provider** takes one adapter, one capability entry and the contract suite.

## Consequences
- Positive: no vendor code in the package; one place for network rules; exact request tests.
- Negative / trade-offs: no real provider has been called. The first live check needs the project owner's key and small cost.
- Follow-ups: before beta, run a manual check of each shipped provider, with synthetic text only until R6 is settled. The `truncate` field comes from Ollama's source code, not its published page, so confirm it on a real server. If time is short, drop Gemini first, then OpenAI-compatible, as the PRD says. Gemini ships only when Q7 is settled.
