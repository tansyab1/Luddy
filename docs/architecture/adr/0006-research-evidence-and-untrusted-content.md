# ADR-0006: Research evidence and untrusted content

| Field | Value |
|---|---|
| Status | Proposed. Becomes Accepted when the architecture gate passes |
| Date | 2026-12-23 |
| Deciders | Architect role (autopilot). The project owner may overrule |

Labels such as [L1] and [D8] refer to `docs/architecture/architecture.md` §13.

## Context
Verdicts must rest on real sources (FR-12 to FR-15). Post text, web pages and model output can contain hostile instructions (NFR-7), and models can invent links. Anthropic does not allow citations and structured output in the same request, so one call cannot return both. Not every provider has search.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| **A. Three steps with a source registry in code** | Links cannot be invented; works the same for native search and Tavily; each step sees little data | Up to 11 model calls for five claims |
| B. One call with native search returning everything | Cheap and quick | Sources mixed into free text; no route for providers without search; hard to verify |
| C. An agent that decides when to search | Flexible | Hostile text can steer it; unclear cost and time |

## Decision
We will use option A.
1. **Summarise and find claims.** One structured call without tools. It returns the short neutral background summary (2 to 4 sentences, FR-11), up to five claims with a suggested query each, and opinions separately. The summary may use only the text it was given and is shown as soon as it is valid. If there are no factual claims, the job ends with the summary and opinions.
2. **Search.** For each claim, one search through Tavily or the provider's search tool. The service sits behind `EvidenceSource`, so it can be replaced or left out of a build. The request contains that claim and nothing else. Code builds the registry from the search response: ID, title, address, date if given, excerpt. Only `http` and `https` addresses are kept.
3. **Compare.** One structured call without tools for each claim. It sees the claim and its evidence, and returns a status, a reason and source IDs.

Code then decides what is shown. An unknown ID is dropped. Supported, disputed or mixed without a remaining source becomes "insufficient evidence". In claims-only mode, results have a type with no verdict field. Three claims run at once for cloud providers, one for loopback models.

**Rules for untrusted content**
- System instructions are fixed. Untrusted text is sent in the user message as JSON-encoded data with a label, and the instructions say to treat it as data. This lowers the risk but does not remove it.
- Drafting has no tools, so hostile text cannot cause a request.
- The voice profile is sent only for drafting.
- Output is parsed, checked for count and length, cleaned of invisible and direction-control characters, and shown as text. In drafts, a link that the user did not select becomes a gap to fill. HTML and Markdown are not rendered.
- Invented facts (FR-5): the instructions forbid invented experience, credentials and statistics, and ask for a visible gap instead. Code finds the gaps, and Insert and Copy warn while one remains. Luddy does not detect invented names or figures; the user's review is the safeguard.
- Drafts from findings (FR-27): the worker passes only the chosen claims, reasons and sources, as marked data. Code adds links, and only if the user asked for them.

## Consequences
- Positive: every shown source was returned by a search. The most important rules are ordinary code with tests.
- Negative / trade-offs: more calls and cost, which the first-search notice and results screen must state. A source can still be wrong, or the comparison mistaken. With native search, excerpts are what the provider returns, which may be short.
- Follow-ups: injection set of at least 30 cases. Accuracy on real posts is not measured by offline tests; the PRD's quality measures need a check with real models. Tavily ships only when Q8 is settled. Without it, Gemini, OpenAI-compatible and Ollama users, including every local model, get claims without verdicts. That narrows FR-14 and is scope decision S1 for the project owner. Brave Search API was checked as the alternative: its data terms are narrower than Tavily's, but its licence for a user's own key is also unclear (architecture §10).
