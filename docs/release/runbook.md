# Runbook

> **Draft. It needs the project owner's and legal review.** There is no server and no telemetry, so there is no dashboard and no automatic alert. Every signal comes from a person.

## Alert rule

Any reported account restriction, or a failure rate of 5% or more in received summaries, pauses the rollout.

- **Account restriction:** one report is enough, also if the cause is not clear. Pause first, then ask.
- **Failure rate:** failed requests out of all requests, without wrong keys, used-up quotas and cancelled requests.

To pause: stop giving out the package, and unpublish the listing or stop its staged rollout in the store's dashboard. Only the owner of the store account can do that. Installed copies go on working: Luddy has no switch that its makers could use from afar. Tell testers directly.

## Signals

| Signal | Where |
|---|---|
| Counts by day | On the user's device: Settings, "Privacy and data", "Usage counts". They hold no content. There is no export yet, so a tester has to read them out |
| Diagnostics | On the user's device, until Chrome closes. See below |
| Installs and removals | The store's dashboard |
| Reports of testers | [OWNER: the way in which testers report] |

Never ask a tester for a key, a post, a draft or a copy of the Chrome profile.

## Read the diagnostics

They hold the last 50 events with names from fixed lists, numbers and a random ID. They never hold text. Luddy writes them only while the user agrees to its terms. They are gone when Chrome closes, or with "Delete everything".

1. Open `chrome://extensions` and turn on developer mode.
2. On Luddy, open the service worker's developer tools.
3. In the console, enter `(await chrome.storage.session.get("diagnostics")).diagnostics`.

| Field | Meaning |
|---|---|
| `event` | `message_refused`, `message_failed`, `subscriber_failed` or `job_finished` |
| `requestId` | A random ID that joins the entries of one request |
| `providerType` | For example `openai` |
| `code` | An error code (E1 to E13 and the like) or a reason of a refusal. The user's texts for them are in `src/shared/i18n/en/errors.ts` |
| `status` | The HTTP status, if there was an answer |
| `durationMs` | How long it took |

The same store also holds the user's posts and drafts under other names. Do not ask for the whole store.

## Common cases

| Report | First step |
|---|---|
| Nothing happens after a click | Has the user agreed, chosen a mode and set up an AI? The panel says what is missing |
| Every request fails | "Test connection" in the AI settings. It names the reason |
| Ollama does not answer | Ollama has to allow the extension. The panel shows the setting under "Show the fix" |
| "Use selection in Luddy" is missing | It is offered only for selected text on LinkedIn |
| Text from LinkedIn's messages is refused | This is by design |

## A security fault

1. Pause the rollout as above.
2. Describe the fault without data of any user, and find the first version with it.
3. Fix it test first and make a new package with the full checklist.
4. If keys could have leaked, tell users to replace them at their providers. [OWNER: how users are told, and which reports the law asks for]

Known for older test builds: Chrome could save text typed in a Luddy tab in the files of its profile. See "Older test builds" in `docs/release/privacy-policy.md`.

## Going back

The store takes only a higher version. To go back, build the old code with a new version number and run the full checklist. Check first that the old code can read what the newer version stored. This was never tried.
