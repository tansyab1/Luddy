# Coding Standards

## 1. Principles

- **Readability first.** Code is read far more than written. Optimise for the next reader.
- **KISS / YAGNI.** Build what the approved spec requires; no speculative abstractions.
- **DRY when repetition is real** (three occurrences), not when it is coincidental.
- **Immutability by default.** Return new values instead of mutating inputs; isolate mutation at the edges (I/O, persistence, UI state stores).
- **Explicit over implicit.** No hidden globals, magic strings or side effects in getters.

## 2. Structure

- MUST organise code **by feature/domain**, not by technical type (`features/billing/…` rather than `controllers/`, `models/`).
- Files: 200–400 lines typical, **800 max**. Functions: **≤ 50 lines**, nesting **≤ 4 levels** (use early returns).
- One public responsibility per module. Keep the public surface small; mark internals private (`_name`, non-exported).
- Layering: `ui → application (use cases) → domain → infrastructure`. Domain code MUST NOT import UI or framework/infrastructure code.
- Configuration via environment variables validated at startup (schema-based, fail fast). No hardcoded URLs, keys or thresholds — use named constants or config.

## 3. Naming

| Kind | Convention | Example |
|---|---|---|
| Variables, functions | camelCase (TS) / snake_case (Python) | `fetchInvoices`, `fetch_invoices` |
| Booleans | `is/has/should/can` prefix | `isActive`, `has_access` |
| Types, classes, components | PascalCase | `InvoiceList` |
| Constants | UPPER_SNAKE_CASE | `MAX_RETRIES` |
| Hooks (React) | `use` prefix | `useInvoices` |
| Files | kebab-case (TS), snake_case (Python), PascalCase for components if framework convention | `invoice-service.ts` |
| CSS classes | kebab-case or utility classes; never raw hex values (use tokens) | `.invoice-row` |

Names describe intent, not implementation (`activeUsers`, not `filteredArr2`). No abbreviations except well-known ones (`id`, `url`, `api`).

## 4. Errors & validation

- MUST validate all input at system boundaries (HTTP, CLI, file, queue, third-party responses) with a schema (Zod, Pydantic, etc.).
- MUST NOT swallow errors. Either handle meaningfully or propagate with context.
- Use typed/domain errors (`InvoiceNotFound`) rather than generic strings. Map them to user-facing messages at the UI/API edge.
- User-facing messages are helpful and never leak stack traces, SQL or internal IDs.
- Log with structured fields (`logger.info("invoice.created", {invoiceId})`). No `console.log`/`print` debugging left in committed code.

## 5. Types

- TypeScript: `strict: true`, no `any` (use `unknown` + narrowing), no non-null `!` without a comment explaining why it is safe.
- Python: type hints on all public functions; `mypy --strict` or `pyright` in CI for new code.
- Model domain states with discriminated unions / enums, not loose booleans (`status: "draft" | "sent" | "paid"`).

## 6. Comments & docs

- Comment **why**, not what. Delete commented-out code.
- Public modules/functions get a one-line docstring describing contract and edge cases.
- `TODO` MUST reference an issue (`TODO(#123): …`).
- Significant technical decisions go into an ADR (`docs/architecture/adr/`).

## 7. Dependencies

- Prefer the platform and the standard library; add a dependency only when it removes real complexity.
- New runtime dependency requires: licence check (MIT/Apache/BSD preferred), maintenance check (recent releases, issues triaged), size check for frontend, and a note in the PR.
- Lock files MUST be committed. Pin versions; update via automated PRs (Renovate/Dependabot).

## 8. Language profiles

### TypeScript / JavaScript
- Formatter: Prettier. Linter: ESLint (typescript-eslint, recommended-type-checked). Tests: Vitest/Jest + Testing Library; E2E Playwright.
- Async: always `await` or return promises; no floating promises. Handle `AbortController` for cancellable requests.
- React: function components + hooks; server state via TanStack Query/SWR, not duplicated into client stores; derive instead of storing computed state.

### Python
- Formatter + linter: Ruff (`ruff format`, `ruff check`). Types: mypy/pyright. Tests: pytest.
- Use `pathlib`, `dataclasses`/Pydantic models, context managers for resources.
- No mutable default arguments; no bare `except:`.

### Other stacks
Add a profile here (formatter, linter, type checker, test runner) in the specification stage and record it in `specs/constitution.md`.

## 9. Required tooling (per project)

The specification stage MUST define the exact commands, and CI MUST run them:

| Check | Example command |
|---|---|
| Format | `pnpm prettier --check .` / `ruff format --check` |
| Lint | `pnpm eslint .` / `ruff check` |
| Typecheck | `pnpm tsc --noEmit` / `mypy src` |
| Unit/integration tests | `pnpm test` / `pytest` |
| Build | `pnpm build` |

## 10. Code review checklist

- [ ] Meets acceptance criteria of the linked task.
- [ ] Readable names; functions small; no deep nesting.
- [ ] Errors handled; inputs validated at boundaries.
- [ ] Tests added/updated and meaningful (see [testing.md](testing.md)).
- [ ] No secrets, debug output, or dead code.
- [ ] UI uses design tokens and existing components (see [design-system.md](design-system.md)).
- [ ] Accessibility and security checklists considered where relevant.
