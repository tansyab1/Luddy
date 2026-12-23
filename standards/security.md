# Security Standard

Baseline: **OWASP ASVS Level 1** for all apps, **Level 2** for apps handling personal, financial or health data. Threats are modelled in the architecture stage (`docs/architecture/threat-model.md`).

## 1. Secrets

- MUST NOT commit secrets, tokens, private keys or real credentials — including in tests, docs, workflow state and agent prompts.
- Secrets come from environment variables or a secret manager; required ones are validated at startup.
- Provide `.env.example` with names only. `.env*` is git-ignored.
- CI runs a secret scanner (gitleaks or trufflehog) on every PR. Any leaked secret is rotated immediately, not just removed from history.

## 2. Input, output & injection

- Validate every external input with a schema (type, length, format, allow-lists).
- Parameterised queries / ORM only — never string-concatenated SQL, shell or LDAP.
- Encode output for its context; no `innerHTML`/`dangerouslySetInnerHTML` with untrusted data unless sanitised (DOMPurify).
- File uploads: size and type limits, content sniffing, stored outside web root, randomised names, malware scan if user-shared.
- Prevent SSRF: allow-list outbound hosts for user-supplied URLs.

## 3. Authentication & sessions

- Prefer a proven identity provider (OIDC) over custom auth.
- Passwords (if any): Argon2id/bcrypt, breach-list check, no composition rules, rate-limited login, MFA available.
- Sessions: `HttpOnly`, `Secure`, `SameSite=Lax` (or `Strict`) cookies; rotate on login; server-side invalidation on logout.
- Tokens: short-lived access tokens, refresh rotation, audience/issuer validation.

## 4. Authorisation

- Deny by default. Check authorisation server-side on **every** request, at the resource level (prevent IDOR).
- Centralise policy checks; test them (allowed and denied cases).
- Admin functions separated and audited.

## 5. Web hardening

- HTTPS only; HSTS (`max-age=31536000; includeSubDomains`).
- Content-Security-Policy with nonces (no `unsafe-inline` scripts), `frame-ancestors 'none'` unless embedding is required.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, restrictive `Permissions-Policy`.
- CSRF protection on state-changing requests using cookies.
- CORS: explicit origins, never `*` with credentials.
- Rate limiting on auth, write and expensive endpoints.

## 6. Data protection & privacy

- Classify data (public / internal / personal / sensitive) in the architecture doc.
- Encrypt in transit (TLS 1.2+) and at rest for personal/sensitive data.
- Collect the minimum; define retention and deletion; support data export/deletion where law requires (GDPR/CCPA/etc.).
- Never log secrets, tokens, passwords or full personal data; mask identifiers.

## 7. Dependencies & supply chain

- Lock files committed; automated update PRs; `npm audit` / `pip-audit` / `osv-scanner` in CI — no unresolved **critical/high** at release.
- Pin GitHub Actions to commit SHAs; least-privilege `permissions:` in workflows.
- Third-party scripts from CDNs use SRI; prefer self-hosting critical assets.

## 8. Errors & logging

- Generic messages to users; detailed context in server logs.
- Security events logged (login success/failure, permission denied, admin actions) with timestamp, actor, resource, outcome.
- Alerts on anomalies (spikes in 401/403/5xx).

## 9. AI-specific (if the app uses LLMs)

- Treat model output as untrusted input: validate before acting, never execute it directly.
- Defend against prompt injection from user content and retrieved documents; keep tools least-privilege; require confirmation for destructive actions.
- Don't send personal/sensitive data to model providers without a recorded legal basis and data processing agreement.

## 10. Gates

| Stage | Security deliverable |
|---|---|
| Architecture | Threat model (STRIDE per trust boundary), data classification, authn/authz design |
| Specification | Security requirements with acceptance criteria |
| Implementation | Tests for authz rules and input validation; secret scan + dependency audit green |
| QA | Security review findings triaged; no open critical/high |
| Deployment | Headers verified on staging; secrets in manager; least-privilege IAM; backups tested |
