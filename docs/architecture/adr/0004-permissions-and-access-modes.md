# ADR-0004: Permissions and access modes

| Field | Value |
|---|---|
| Status | Proposed. Becomes Accepted when the architecture gate passes |
| Date | 2026-12-23 |
| Deciders | Architect role (autopilot). The project owner may overrule |

Labels such as [L1] and [D8] refer to `docs/architecture/architecture.md` §13.

## Context
FR-17 requires a side-panel-only mode without LinkedIn access. FR-24 requires Luddy to be inactive on messaging pages. Users may enter any HTTPS endpoint (FR-19). The store requires the narrowest permissions [D7]. The PRD and UX specification left open whether FR-17 and FR-24 can both hold.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| **A. No required host access; every host optional and requested singly** | Smallest install warning; side-panel-only mode really has no site access; the user sees each host | One Chrome prompt for each provider; the manifest must list `https://*/*` as optional to allow custom endpoints |
| B. LinkedIn and known providers required | Fewer prompts | Access before consent; breaks FR-17 |
| C. As A, but without custom HTTPS endpoints | No broad optional pattern | Drops part of FR-19 |
| D. `activeTab` for reading on demand | No lasting access | Needs a toolbar click for each page; cannot show controls beside posts |

## Decision
We will use option A.

```json
"minimum_chrome_version": "116",
"permissions": ["storage", "sidePanel", "contextMenus", "scripting"],
"optional_host_permissions": ["https://*/*", "http://localhost/*", "http://127.0.0.1/*"]
```

| Permission | Why |
|---|---|
| `storage` | `storage.session` only: drafts, results and session-only keys. Settings are in IndexedDB, which needs no permission |
| `sidePanel` | The side panel |
| `contextMenus` | "Use selection in Luddy", shown only on `https://www.linkedin.com/*` |
| `scripting` | Adds the in-page scripts only after the user chooses in-page mode |

- `https://www.linkedin.com/*` is requested only for in-page mode. Then the trigger script is registered at runtime. Leaving the mode unregisters it and gives the access up.
- One provider host is requested when the user presses "Test connection" or saves an endpoint. It is given up when that provider is removed. If the user refuses, E13 appears.
- `permissions.request` is called directly in the click handler, before any waiting, because Chrome requires a user gesture [D5].
- There is no `tabs`, `activeTab`, `cookies`, `webRequest`, `declarativeNetRequest` or `downloads` permission, no static content script and no web-accessible resource.

**FR-17 and FR-24.** Chrome gives the right-click handler the page's address without host access [L1]. Selections from messaging pages are therefore discarded in both modes. Two cases remain outside Luddy's knowledge and rely on the visible note: pasted text, and text selected in LinkedIn's floating message window in side-panel-only mode.

IPv6 loopback is left out because it failed under the production content security policy [L5].

## Consequences
- Positive: the user can check in Chrome's own settings that side-panel-only mode has no access to LinkedIn.
- Negative / trade-offs: store reviewers may question `https://*/*`. If it is refused, option C is the fallback: list the known providers and drop custom HTTPS endpoints.
- Follow-ups: write the store justification for each permission. Check the real permission prompt by hand in QA, since automated tests cannot click it. Update the snapshot test only through a new ADR.
