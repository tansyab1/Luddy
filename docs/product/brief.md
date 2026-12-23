# Product Brief — Luddy

| Field | Value |
|---|---|
| Owner | Product manager (BMAD PM role; the project owner confirms) |
| Status | In review |
| Date | 2026-12-23 |
| Source | `docs/idea.md` |

Labels used here: **User** = stated in `docs/idea.md` by the user. **Evidence [S#]** = a source in §9, accessed 2026-12-23. **Assumption** = not validated.

## 1. Vision
People take part in professional conversations on LinkedIn with something worth saying, and with a clear view of what is and is not supported by evidence. Luddy helps them understand a post, check its claims against cited sources and draft a comment in their own voice, without leaving the page. They choose which AI does the work, including one running on their own computer. The person always decides and always presses LinkedIn's own button.

## 2. Problem statement
**Who and what (User).** LinkedIn users want better engagement quality, a stronger personal brand and more value from the platform. Writing thoughtful comments takes time, and checking a post means leaving LinkedIn.

**How they cope today (Assumption).** They copy text into a separate AI chat, post a generic reply, or stay silent. No user interviews or usage data were supplied, so this is a hypothesis to test in the beta (§8, R9).

**Why current alternatives fall short.**
- Comment generators are plentiful (§5), so drafting alone is not a differentiator. The listings reviewed focus on speed and volume and do not advertise cited fact-checking [S12, S13].
- Automated comments carry a real cost. LinkedIn says it may limit their reach and restrict the member [S4]. **Assumption:** generic, AI-sounding comments also harm a person's credibility, even when posted by hand.
- General fact-checking extensions exist, including one supporting local models, but it states that it only forwards text to a model and does not itself check facts [S15].
- A model without evidence is a weak fact-checker. One study found macro F1 of roughly 0.1 to 0.3 from built-in knowledge alone. Web search helped, but inconsistently [S16].

## 3. Target users & personas
All personas are **Assumptions** derived from the segments in `docs/idea.md`. None is based on interviews.

| Persona | Context | Goals | Pain points |
|---|---|---|---|
| **Maya, independent consultant** (primary) | Engages on LinkedIn several times a week on desktop. Installs extensions but is not technical | Contribute credible comments that show expertise | A blank comment box; drafts that sound like AI; fear of repeating a false claim |
| **Daniel, B2B founder** (primary) | Replies to comments on his own and others' posts between meetings | Reply promptly and professionally, in the language of the thread | Long threads; losing context; switching tabs |
| **Priya, privacy-conscious engineer** (secondary) | Has API keys and runs Ollama locally | Control cost, model and data flow | Tools that proxy content through a vendor server; unclear data handling |

## 4. Value proposition
Luddy is for people who want to be worth reading, not to comment more often.

1. **Evidence next to the draft.** Every factual verdict shows its sources or says that evidence is insufficient. Without a search source, Luddy lists the claims to check and gives no verdict.
2. **Your model, your data path.** Several cloud providers, any OpenAI-compatible endpoint, or a local model. Luddy has no server, and shows where text will go before it goes.
3. **Restraint by design.** One post at a time, on request. Luddy never submits anything, and it is candid about LinkedIn account risk.

## 5. Market & competitors
Prices are as published on 2026-12-23. "Not verified" means no reliable public figure could be read.

| Alternative | Strengths | Weaknesses | Our angle |
|---|---|---|---|
| **Social Media Comment Generator** (Onibaku): in-page drafts for LinkedIn, X, Facebook and YouTube. Free 10 drafts/month; Basic £5.99/month or £39/year [S12] | Drafts only and never posts; replies; voice settings; follows the post's language; 458 users | Sends text to the vendor's server; no model choice or fact-checking advertised | Direct-to-provider or local, plus cited research |
| **LinkedScribe**: three drafts per post using the user's OpenRouter key. Free [S13] | Closest to Luddy: bring your own key, post-specific drafts, "Use this" insertion | OpenRouter only; no fact-checking or local model advertised; no ratings yet | Provider breadth, local models, evidence, honest risk disclosure |
| **AI Commenter for LinkedIn**: free 3 comments/day, paid Pro; Pro price not verified [S14] | Simple | Model and tone choice are paid; 4 users listed | Those controls are free in Luddy |
| **Taplio**: LinkedIn content suite. Starter $39, Growth $69 and Pro $199/month; AI starts at Growth [S17, search excerpts of vendor pages only] | Broad: writing, scheduling, analytics | Cost; built around content volume | A focused copilot with no subscription |
| **Engage AI**: now leads with a paid engagement community, $50/month individual [S18] | Established brand | LinkedIn says engagement pods are not allowed [S4] | Luddy never coordinates or manufactures engagement |
| **Grammarly**: general in-page writing assistant. Free tier with 100 AI prompts/month; Pro reported at $12/month billed annually or $30 monthly [S19; Pro price from search excerpts] | Works across sites; trusted; polished inline experience | Not specialised in LinkedIn threads or claim-checking | Post and thread context, plus evidence |
| **Gemini in Chrome**: browser assistant that can use the current tab [S20] | Built in; general questions without copying | Current tab is shared by default; Google models only | On-request reading of one post; provider choice; draft goes to the composer |
| **Fact Spreader**: sends selected text to cloud or local models. Free, Apache-2.0 [S15] | Closest on local models and fact-checking | States it does not fact-check itself; not LinkedIn-specific; 5 users | Verdict rules that require evidence |

**Reading of the market.** No reviewed product combined LinkedIn drafting, cited fact-checking and a choice of cloud or local models. This was a desk review of public listings, not hands-on testing, so it is not proof that none exists. A listing titled "LinkedIn Fact Checker" advertises sourced claim verification, but its page could not be read in full.

## 6. Success metrics (north star + guardrails)
All targets are **Assumptions**. Luddy sends no telemetry, so they are measured in a beta (goal: 20 or more volunteers) from content-free summaries that testers choose to export. Definitions are in PRD §6.

- North star: **used suggestions per weekly active user**, median ≥ 3. "Used" means inserted or copied.
- Supporting: activation ≥ 60% within 24 hours (testers who send no summary count as not activated); usefulness ≥ 40% of suggestion sets used; week-4 retention ≥ 25%.
- Guardrails: 100% of verdicts carry a source or say evidence is insufficient; 0 LinkedIn submissions by Luddy; 0 requests carrying page content without a user action; generation failure rate < 5%, excluding invalid keys and exhausted quota; any reported LinkedIn account restriction triggers a review before wider release.

## 7. MVP boundary
**In**
- Comment and reply suggestions for public posts and comment threads, shown in LinkedIn's page next to the composer (in-page mode) and inserted after a click.
- Research and fact-check of one post, with sources, in the browser side panel.
- Providers: OpenAI, Anthropic, Google Gemini (subject to a terms check, PRD Q7), any OpenAI-compatible endpoint, and Ollama.
- Live evidence from native search (OpenAI, Anthropic) or the user's own Tavily key (any provider).
- Voice profile: tone, expertise, language, phrases to avoid.
- Two modes: **in-page**, and **side-panel only**, which adds nothing to LinkedIn's page.
- Desktop Chrome, English interface.

**Out**
- Any automatic post, send, like, connect, follow or navigation; bulk or queued generation.
- Private messages (first candidate for v1.1).
- Profile scraping, lead generation, background collection, LinkedIn private APIs.
- Luddy accounts, backend, billing, cloud sync, team features, telemetry.
- Mobile, Firefox, Safari, other social networks, scheduling, analytics dashboards.
- Any attempt to hide Luddy from LinkedIn's detection.

## 8. Risks & assumptions
| Assumption / risk | Impact | How we validate / mitigate |
|---|---|---|
| **R1. LinkedIn does not permit this kind of extension.** Section 8.2 prohibits software that copies the Services and prohibits "inserting elements into the Services"; the help page also lists tools that act "via your interaction with the tool" [S1, S2]. **A human in the loop does not remove this risk.** Users could face restricted features or accounts | High | Owner: project owner. Disclose before use; offer side-panel-only mode; no automation, bulk use or evasion. Project owner confirms acceptance before public release |
| **R2. LinkedIn detects extensions.** It confirms that it looks for extensions it considers in violation [S5] | High | Owner: project owner. Disclose it; do not evade; re-check the terms before each release |
| **R3. Chrome Web Store rejection or removal** over user data, permissions or single purpose [S6–S9] | High | Owner: PM. Policy requirements are built into the PRD; pre-submission checklist |
| **R4. LinkedIn's page changes and breaks integration** | High | Owner: architect. Isolated page adapter; side panel and copy as fallback; fixture tests |
| **R5. Wrong or overconfident verdicts.** Search can also increase incorrect assessments [S16, S21] | High | Owner: PM. Evidence rule, "insufficient evidence" outcome, visible sources, evaluation set |
| **R6. Personal data of third parties reaches AI providers** | High | Owner: project owner with legal advice. On-request only, data minimisation, disclosure, messages excluded |
| **R7. API keys stolen from the browser** | High | Owner: architect. Keys never reach the page; encrypted at rest; session-only option |
| **R8. Setup is too hard for non-technical users.** Bringing a key is a barrier | High | Owner: UX designer. Guided setup, connection test, activation metric |
| **R9. Assumption: the problem and personas are real** | High | Owner: PM. At least 5 interviews and a beta before investing beyond the MVP |
| **R10. Prompt injection from posts or web pages** | Medium | Owner: architect. Treat all content as untrusted; output is only ever text; no automatic action |

## 9. Sources
All accessed 2026-12-23. Unless noted, the page itself was read.

| ID | Source | Used for |
|---|---|---|
| S1 | LinkedIn User Agreement, effective 2025-11-03: https://www.linkedin.com/legal/user-agreement | §3.4 account limits; §8.2 prohibitions |
| S2 | LinkedIn Help, "Prohibited software and extensions" ("Last updated: 2 weeks ago"): https://www.linkedin.com/help/linkedin/answer/a1341387 | Current third-party tool rules |
| S3 | LinkedIn Help, "Automated activity on LinkedIn": https://www.linkedin.com/help/linkedin/answer/a1340567 | Consequences and recovery |
| S4 | LinkedIn Pressroom, 2026-03-13: https://news.linkedin.com/2026/authentic-content-and-conversations | Definition and treatment of automated comments; pods |
| S5 | BleepingComputer, 2026-04-03: https://www.bleepingcomputer.com/news/security/linkedin-secretly-scans-for-6-000-plus-chrome-extensions-collects-data/ | Extension detection and LinkedIn's statement |
| S6 | Chrome Web Store Program Policies: https://developer.chrome.com/docs/webstore/program-policies/policies | Permissions, disclosure, single purpose |
| S7 | Chrome Web Store, Limited Use: https://developer.chrome.com/docs/webstore/program-policies/limited-use | Data transfer limits |
| S8 | Chrome Web Store, User Data FAQ: https://developer.chrome.com/docs/webstore/program-policies/user-data-faq | In-product consent; encryption |
| S9 | Chrome Web Store, Manifest V3 requirements: https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements | Remote code |
| S10 | OpenAI, Web search: https://developers.openai.com/api/docs/guides/tools-web-search and pricing: https://developers.openai.com/api/docs/pricing | Native search, citation duty, cost |
| S11 | Anthropic, Web search tool: https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool and authentication: https://platform.claude.com/docs/en/manage-claude/authentication | Native search, citation duty, cost, browser access |
| S12 | Store listing: https://chromewebstore.google.com/detail/ffmallpmnjkabhcdiphboclnmipgeemh | Competitor |
| S13 | Store listing: https://chromewebstore.google.com/detail/egnfcbilbaejemfpgmgapcedopnaigad | Competitor |
| S14 | Store listing: https://chromewebstore.google.com/detail/iodoelgmgpdpcglfedkgnicegdcjidde | Competitor |
| S15 | Add-on listing: https://addons.mozilla.org/en-US/firefox/addon/fact-spreader/ | Competitor |
| S16 | Stanford Cyber Policy Center: https://cyber.fsi.stanford.edu/news/ai-chatbots-struggle-fact-checking-curated-evidence-can-help | Fact-checking accuracy (PolitiFact claims only) |
| S17 | Taplio: https://taplio.com/blog/taplio-pricing (search excerpts only; the page did not render as text) | Competitor price |
| S18 | Engage AI: https://engage-ai.co/pricing/ | Competitor |
| S19 | Grammarly: https://www.grammarly.com/plans (tiers read; Pro price from search excerpts of third-party pages) | Competitor |
| S20 | Google, Use Gemini in Chrome: https://support.google.com/chrome/answer/16283624 | Alternative |
| S21 | arXiv 2503.18293 (abstract): https://arxiv.org/abs/2503.18293 | Search can add incorrect assessments |
| S22 | Gemini API, Grounding: https://ai.google.dev/gemini-api/docs/google-search and terms: https://ai.google.dev/gemini-api/terms | Grounding limits, unpaid tier data use, permitted use, cost |
| S23 | Ollama FAQ: https://docs.ollama.com/faq, cloud: https://docs.ollama.com/cloud, web search: https://docs.ollama.com/capabilities/web-search | Extension origin, cloud models, search needs an account key |
| S24 | Tavily credits: https://docs.tavily.com/documentation/api-credits | Search key cost |
| S25 | Chrome side panel API: https://developer.chrome.com/docs/extensions/reference/api/sidePanel | Side panel availability |
| S26 | Brave Search API: https://brave.com/search/api/ | Search alternative considered |
