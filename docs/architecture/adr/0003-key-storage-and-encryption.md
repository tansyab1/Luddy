# ADR-0003: Storage of keys and settings, and encryption at rest

| Field | Value |
|---|---|
| Status | Proposed. Becomes Accepted when the architecture gate passes |
| Date | 2026-12-23 |
| Deciders | Architect role (autopilot). The project owner may overrule |

Labels such as [L1] and [D8] refer to `docs/architecture/architecture.md` §13.

## Context
NFR-6 requires AES-256 at rest, keys that never reach pages, and honest wording about limits. The Chrome Web Store expects strong encryption at rest [D7]. Chrome gives extensions no access to the operating system's key store. In Chrome 116, content scripts can read `storage.local`, and the call that blocks this does not exist there [L2]. They can also write to it: a test script restored withdrawn consent and switched the provider in Chrome 116 [L7]. Consent and settings are not secret, but they decide whether and where text is sent, so they need the same protection from pages.

## Options considered
| Option | Pros | Cons |
|---|---|---|
| **A. AES-GCM with a non-extractable key; key and ciphertext in extension-origin IndexedDB; session-only choice** | No extra step for the user; out of reach of content scripts; JavaScript cannot export the key [L2] | The key lies in the same profile as the data, so a copy of the whole profile can be decrypted |
| B. Key derived from a passphrase | Protects a stolen profile while Chrome is closed | Asked for at every start; forgotten passphrases lose keys; no help against malware while in use |
| C. `storage.local`, with encryption for keys | Simple; built-in change events | Readable and writable by content scripts in Chrome 116; the key still needs another home |
| C2. `storage.local` for settings, each record signed | Detects changes | A page process could still delete records or put back an older signed one, such as an earlier consent |
| D. Session-only for everyone | Nothing on disk | Paste a key after every restart; poor for daily use |

## Decision
We will use option A, with "Forget when Chrome closes" as a choice for each key.
- A 256-bit AES-GCM key is created with Web Crypto as non-extractable. Each write uses a new random 96-bit IV, and the record's ID is authenticated as additional data together with the key's allowed origin and storage choice. Before each use, the worker compares that origin with the destination. A mismatch stops the call.
- The voice profile is encrypted in the same way.
- Session-only keys are kept in `storage.session`, which content scripts cannot read [L2].
- Consent, mode, provider settings, the search notice and usage counts are in the same IndexedDB database, unencrypted. Only the worker reads and writes them. Page processes cannot open the extension's database [L7].
- `storage.local` and `storage.sync` are not used. A lint rule enforces this.

**What this protects:** keys and writing samples are not readable as plain text in files or backups, LinkedIn's page and Luddy's page scripts cannot read them, and Chrome does not sync them.

**What it does not protect:** malware on the computer, someone using the unlocked Chrome profile, or someone who copies the whole profile. The interface must say this and recommend a separate key with a spending limit.

## Consequences
- Positive: meets NFR-6 without a passphrase; one database to delete; consent and destination cannot be changed from LinkedIn's process.
- Negative / trade-offs: IndexedDB has no change event across contexts, so the worker sends a content-free `state.changed` signal. "Encrypted" may sound stronger than it is, so wording is reviewed in QA. If the profile is damaged, the user enters keys again.
- Follow-ups: an end-to-end test searches the profile folder for a marker key. A Chrome 116 test tries to change consent from a content script (SR-26). An optional passphrase can be added later without changing stored formats, because records carry a version.
