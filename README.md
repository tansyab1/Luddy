# Luddy

An AI side panel for Chrome that helps you understand public LinkedIn posts and draft your own replies.

**State: in development. Nothing has been released, and no package can be made** until the project owner has taken the open decisions in `docs/release/checklist.md`.

## What Luddy is

- You select or paste a post. Luddy suggests three comments or replies. You edit one, copy it and post it yourself.
- Research sums up a post, lists its claims and, where a web search is available, looks for sources.
- You bring your own AI: OpenAI, Anthropic, a server that speaks OpenAI's format, or a model on your computer through Ollama.
- Luddy has no server. Text goes from your browser to the AI that you chose. Keys stay on your device.

The code also holds an in-page mode, Google Gemini and the search service Tavily as optional parts. The first release is planned without them.

## Setup

You need Node.js 24, pnpm 10 and Chrome 116 or newer. The end-to-end tests are set up for Linux.

```sh
pnpm install
pnpm browsers:install
pnpm dev
```

The last command opens a browser with Luddy, made-up pages and a made-up AI. It needs no key and asks no real service.

To try your own Chrome instead, run `pnpm build`, open `chrome://extensions`, turn on developer mode and load the folder `.output/production/chrome-mv3`. This is a development build with real providers: requests to them can cost you money.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Luddy in a browser with made-up data |
| `pnpm build` | The production build |
| `pnpm test` | Unit and integration tests |
| `pnpm test:e2e` | Tests in Chromium with the real extension |
| `pnpm test:e2e:116` | The same in Chrome 116, the oldest supported version |
| `pnpm test:e2e:first-release` | Tests of a build with the parts of the first release. It replaces `.output/e2e` |
| `pnpm verify:quick` | Format, lint, types, tokens and unit tests |
| `pnpm verify` | All checks before a merge |
| `pnpm check:release --channel beta` | Says what is missing for a release |
| `pnpm release:package --channel beta` | Makes a package, if nothing is missing |

These variables choose the parts of a build:

| Variable | Values |
|---|---|
| `LUDDY_IN_PAGE` | `on` or `off` |
| `LUDDY_GEMINI` | `on` or `off` |
| `LUDDY_SEARCH_SERVICES` | `none` or `tavily` |

Two tools are run by hand: `node scripts/probe-context-menu.mjs` checks Chrome's right-click item, and `node scripts/sanitize-fixture.mjs` cleans a saved page for the tests. Read the notes at the top of each file first.

## Limits

- AI makes mistakes. Drafts can be wrong and verdicts can be wrong. Nobody has measured their quality yet: `tests/evaluation`.
- The page adapter of the in-page mode rests on assumptions about LinkedIn's pages. It was never tested on the real site.
- No real AI provider or search service was used in the automated tests.
- Text that you select or paste is sent as it is, with any names in it.
- Hostile text in a post can influence a model. Luddy shows its answers as plain text, never acts on them, and leaves the decision to you.
- The interface is in English. Chrome for computers only.

## LinkedIn risk

Luddy is not approved by or connected to LinkedIn. LinkedIn's rules do not allow extensions that copy its content or add things to its pages. LinkedIn could restrict your features or your account. The project owner has not decided yet whether to accept this risk for a release (R1).

## More

- What it should do: `specs/requirements.md`. How it is built: `docs/architecture/architecture.md`
- State of the work, and known faults: `docs/reports/implementation-report.md`
- Drafts for a release, not reviewed: `docs/release/`

License: MIT, see `LICENSE`.
