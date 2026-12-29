# ADR-0002: Extension contexts, messaging and job lifetime

| Field | Value |
|---|---|
| Status | Proposed. Becomes Accepted when the architecture gate passes |
| Date | 2026-12-23 |
| Deciders | Architect role (autopilot). The project owner may overrule |

Labels such as [L1] and [D8] refer to `docs/architecture/architecture.md` §13.

## Context
Content scripts run inside LinkedIn's process and are less trustworthy than extension pages [D6]. Keys must never reach them (NFR-6). Requests can take 60 to 240 seconds, but Chrome stops an idle service worker after 30 seconds and drops a `fetch` that takes over 30 seconds to answer [D1, L3]. LinkedIn's page needs a card that does not slow the page down before use.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| **A. Service worker does all network and key work; UI holds an open port with a 20 s heartbeat** | One guarded place for keys, consent and network; documented keep-alive behaviour; full 240 s jobs passed in Chrome 116 and 159 [L8] | Relies on a timer while a job runs; a crash loses the running job |
| B. Offscreen document runs the requests | Not tied to the worker's idle timer | Extra permission; needs a declared reason that does not fit; a second trusted context |
| C. Side panel makes its own requests | Simple for the panel; page lifetime | Two network paths and two places that read keys; no help for the in-page card |
| D. Card inside an extension-origin iframe | Strong isolation from the page | Needs a web-accessible page that LinkedIn can frame and detect; harder sizing and focus |

## Decision
We will use option A.
- In-page scripts are a small trigger and, after activation, a card in a closed shadow root. They exchange text and task names with the worker and nothing more.
- Every message passes one gate: sender, schema, consent, mode, destination (architecture §7.1).
- A job runs while its port is open. Closing the port, cancelling, or reaching a time limit aborts every request in the job.
- The heartbeat runs only during a job, so Luddy never keeps the worker alive when idle.
- State that must outlive a worker restart is in `storage.session`, never only in a variable. Lasting state is in IndexedDB (ADR-0003).

## Consequences
- Positive: one place to test security rules; content scripts have nothing worth stealing; cancelling is immediate.
- Negative / trade-offs: if Chrome stops the worker, the user must try again. The 240 s ceiling is close to Chrome's documented 5-minute limit for one request, so it must not be raised without a new test.
- Follow-ups: an end-to-end test of a full 240 s job in both Chrome versions, run nightly because of its length, observed from outside the worker, because an attached debugger keeps a worker alive. Revisit option B if Chrome changes the keep-alive rules.
