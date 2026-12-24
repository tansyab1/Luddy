# Release policy

`policy.json` holds the decisions without which no release package is made. **Only the project owner adds entries.** No agent, test or script may do so. It was committed with an empty list, so no package can be made.

## Commands

- `pnpm check:release --channel beta` or `--channel public` says what is missing.
- `pnpm release:package --channel beta` or `--channel public` asks the same question first. It is the only command that is meant to make a package, in `.output/release/`. Its second half, `scripts/build-release.mjs`, refuses to start in a folder with a repository, or without the commit that the first half names to it. That stops a mistake, not a person: whoever sets the variable `PACKAGE_COMMIT` by hand in a copy can build from any files. The command prints the commit, the folder of pnpm's store and the SHA-256 of the package. Each start removes the package before it. While one run is at work, a second one for the same folder refuses and changes nothing. A run that was killed blocks nobody. The lock is the file `.output/release.lock`: whoever deletes `.output` during a run removes the lock, and a second run can start beside the first. Do not do that.

Both need the address of the published privacy policy in the variable `LUDDY_PRIVACY_POLICY_URL`. A `.env` file does not count here. It must be public: names for examples, for this computer and for private networks, such as `.local` or `.internal`, are refused. The check does not open the address: a person must.

## Where the package comes from

`pnpm release:package` builds the last commit, not the working folder:

1. It refuses if git shows an open change, so that nobody believes a change is in the package.
2. It takes the commit out of git into a new folder below `~/.cache/luddy-release/` and compares every file with the commit. Ignored files, and changes that git was told to hide, cannot get in.
3. It installs there exactly the packages of `pnpm-lock.yaml`, from pnpm's store on this computer. Nothing is downloaded, and no script of a package runs. If something is missing, run `pnpm install --frozen-lockfile` first.
4. It builds with `NODE_ENV=production` and the five `LUDDY_…` settings. Of the shell's other variables only `PATH` reaches the build. Its home folder is an empty one. A `.gitignore` in the folders above does not count, and a `.ignore` or a `node_modules` there stops the command. "Above" means the real place: if the home folder or the cache is a link, the folders above its target count. The policy and the check come from the same commit.

What this does not cover:

- `scripts/package-release.mjs` itself, with the `check-release.mjs` and `dev.mjs` that it loads, runs from the working folder. So do `git`, `tar`, `node` and `pnpm` of this computer. Somebody who changes one of them can change the result.
- `scripts/stay-inside.mjs` covers only what Node itself loads through its module search: the tools, the configuration and their packages. Vite and Tailwind look for packages with a search of their own, and it does not see that. A test took a script and a style from a `node_modules` above the build folder into a package. That is why such a folder now stops the command before the build. It is looked for once, at the start: one that somebody adds during the build is not noticed.
- A file that a script or a style of the commit names by its path outside the build folder (`../../x`) is not looked for. The review of the commit must find it.
- The shell and pnpm's own settings choose the store, for example with `npm_config_store_dir`. Read the line `Packages from:` in the output.
- A run that was killed leaves its folder in `~/.cache/luddy-release/`. You can delete it.
- The files in pnpm's store are checked by their size and time. A changed file of the same size whose time was put back is not noticed. On a computer that you do not trust, use a new store.
- Two runs for one commit on one computer made the same file, byte by byte. Whether another computer makes the same one was not tried.
- `LUDDY_CHANNEL=beta pnpm build` is not a release. It only asks for the approvals. It does not look at git, at the installed packages, or at whether the address of the privacy policy is public. It makes an unpacked folder, `.output/production/`, from whatever lies in the working folder. Never publish that folder.

A package never holds `privacy-draft.html`, the draft that other builds show in place of the policy. A build with an address leaves it out, and the check of the finished package refuses it.

## Entries

| ID | What the owner decides | Without it |
|---|---|---|
| R1 | The risk that LinkedIn restricts a user's account | No package |
| R6 | The legal basis for other people's data, and the data processing terms of each AI provider and search service in the build | No package |
| Q7 | Google's terms for Gemini | Gemini is left out |
| Q8 | The terms of the search service | The search service is left out |
| C1 | The check of LinkedIn's real markup | In-page mode is left out |

Every entry needs all of these fields:

| Field | Content |
|---|---|
| `id` | One of the five IDs. Each may stand there once |
| `name` | The person who decided |
| `date` | The day of the decision, as `YYYY-MM-DD`. Not in the future |
| `decision` | `approved` or `rejected` |
| `channels` | `beta`, `public` or both. An approval for one does not count for the other |
| `evidence` | Where the reasons can be read |
| `services` | R6 only: each service whose terms were settled. Every build holds `openai`, `anthropic`, `compatible` and `ollama`; `gemini` and `tavily` are optional parts |

This pattern is refused until it is filled in:

```json
{
  "entries": [
    {
      "id": "R1",
      "name": "",
      "date": "",
      "decision": "",
      "channels": [],
      "evidence": ""
    },
    {
      "id": "R6",
      "name": "",
      "date": "",
      "decision": "",
      "channels": [],
      "evidence": "",
      "services": []
    }
  ]
}
```

One wrong entry, an unknown field or an unknown ID makes the whole file invalid. Entries do not expire: look at them again when the terms change.

## Parts

An approved part is still left out unless it is switched on by name, for example with `LUDDY_GEMINI=on`. A part that is switched on without its approval stops the command.

Two parts cannot be released by an entry alone. Both also need a change of the code:

- **In-page mode:** the finding H1 is open (`docs/reports/implementation-report.md` §6). The check holds it as a blocker.
- **Search service:** `src/shared/config/build-settings.ts` refuses any search service in a build for a channel. Decision S1 is open.

## What this is not

This is a safeguard against mistakes, not a lock. Whoever can change the repository can also change this file or the check. The owner has to set up two controls that make it stronger:

1. A required review by the owner for every change in `release/`, `scripts/check-release.mjs`, `scripts/package-release.mjs`, `scripts/build-release.mjs`, `scripts/stay-inside.mjs`, `scripts/dev.mjs`, `pnpm-lock.yaml` and `wxt.config.ts`.
2. An account of the Chrome Web Store from which only the owner can publish.

Neither exists as far as this repository shows.
