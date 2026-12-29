# App Idea — Luddy

> Statements without a label come from the user. Lines marked "Assumption:" were filled in by the conductor and need confirmation.

## One-sentence concept
Luddy is an AI assistant integrated into LinkedIn as a browser extension: an intelligent copilot that, while users browse, analyzes posts and conversations in context, suggests natural and professional comments or replies directly within LinkedIn's interaction interface, and provides in-depth research, fact-checking and contextual information without leaving the platform.

## Target users
- LinkedIn users who want better engagement quality, a stronger personal brand and more value from the platform.
- Assumption: primary segment is professionals who engage on LinkedIn several times a week (consultants, founders, job seekers, sales and marketing people, subject-matter experts), comfortable installing an extension but not necessarily technical.
- Assumption: secondary segment is privacy-conscious or technical users who bring their own API key or run a local LLM.

## Problem
- Writing thoughtful, professional comments and replies takes time, and checking a post's claims or background means leaving LinkedIn.
- Assumption: users cope today by copying text into a separate AI chat tab, posting generic replies, or not engaging. No user research has been supplied; the product stage must treat this as a hypothesis.

## Core user journeys
1. As a LinkedIn user, I want comment suggestions based on the post and its discussion, so that I can contribute something natural and relevant.
2. As a LinkedIn user, I want reply suggestions for comment threads and conversations, so that I can respond professionally in context.
3. As a LinkedIn user, I want to research and fact-check a post in place, so that I can judge its claims and add informed context without leaving the page.
4. As a user, I want to choose among several AI API providers or a local LLM, so that I control cost, privacy and customization.
5. Assumption: As a user, I want to set my tone, expertise and language, so that suggestions sound like me and support my personal brand.

## Platforms
- Browser extension operating on LinkedIn's website.
- Assumption: desktop Chrome first (Manifest V3), with other Chromium browsers such as Edge expected to work. Firefox, Safari and mobile come later.

## Brand & feel
- Product name: Luddy.
- Assumption: adjectives are thoughtful, credible, unobtrusive. It should sit comfortably inside LinkedIn while being clearly identifiable as Luddy, never imitating LinkedIn's own branding.
- Assumption: no existing brand assets; admired products are Grammarly (inline assistance) and Perplexity (cited answers).

## Constraints
- Flexible multi-provider AI architecture supporting multiple AI APIs as well as local LLMs.
- Suggestions appear directly within LinkedIn's interaction interface.
- Assumption: no Luddy backend in the MVP. Users bring their own API key, stored locally in the browser; requests go directly from the extension to the selected provider or local endpoint.
- Assumption: human in the loop always. Luddy inserts a draft only after a user action and never posts, sends, likes, connects or navigates on the user's behalf.
- Assumption: only content the user is currently viewing is read, only on user request. No bulk scraping, background collection or use of LinkedIn private APIs.
- Known risk: LinkedIn's User Agreement restricts third-party extensions that scrape, modify the appearance of, or automate its site. The limits above reduce but do not remove the risk of account restrictions or store removal. The product stage must verify the current terms and record the risk.
- Known risk: LinkedIn's DOM is undocumented and changes often; page integration must be isolated and fail gracefully.
- Assumption: private messages contain third-party personal data, so sending them to a cloud provider requires a clear disclosure and explicit user action (GDPR-aware design).
- Assumption: TypeScript, WCAG 2.2 AA, open-licensed assets only, small team, no fixed deadline, no paid infrastructure.
- Automated tests must use local fixtures and mocked providers, never a real LinkedIn account or paid API.

## Success metrics
All targets are assumptions, to be refined in the product stage:
- Activation: at least 60% of installers configure a provider and generate a first suggestion within 24 hours.
- Usefulness: at least 40% of generated suggestions are inserted, with or without edits.
- Retention: at least 25% of activated users are active in week 4.
- Research trust: every factual verdict shows its sources or explicitly says evidence is insufficient.
- Measurement must respect privacy: no content telemetry; any analytics is opt-in or local.

## Monetization
Assumption: free MVP; users pay their chosen AI provider directly. A paid hosted tier may be explored later.

## Out of scope
All items are assumptions:
- Automatic posting, messaging, liking, connecting or any engagement automation.
- Bulk data collection, lead generation and profile scraping.
- Hosted accounts, billing, team features and cloud sync.
- Mobile apps, and social networks other than LinkedIn.
- Post scheduling and analytics dashboards.

## Open questions
- Which providers ship in the MVP? Assumption: OpenAI, Anthropic, Google Gemini, any OpenAI-compatible endpoint, and Ollama for local models.
- How does fact-checking obtain live sources: provider-native web search, a user-supplied search API key, or both? How should it behave for local models without search?
- Are private message replies in the MVP, or only public posts and comments?
- What do LinkedIn's current terms and the Chrome Web Store policies permit, and what disclosures are required?
- Which interface languages are needed? Assumption: English UI, with suggestions in the language of the post.
