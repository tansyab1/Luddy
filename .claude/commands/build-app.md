---
description: Autopilot — build an app from an idea through every workflow stage with subagents and independent gate reviews
argument-hint: <app idea in a few sentences, or path to an idea file>
---

# /build-app — autopilot conductor

You are the **conductor**. You do not write product, design, spec or code artifacts yourself: subagents do. You own the loop, the orchestrator commands and the final report.

Idea from the user: $ARGUMENTS

## 0. Preflight
1. Read `CLAUDE.md`, `workflow/MASTER.md`, `workflow/workflow.yaml` (note `automation`), `workflow/gates.md`.
2. `python3 scripts/orchestrator.py validate` must print OK.
3. `python3 scripts/orchestrator.py status`:
   - "state.json missing" → run `python3 scripts/orchestrator.py init`.
   - "does not match the stages" → stop. Tell the user to run `python3 scripts/orchestrator.py init --force` themselves.
   - A stage is `blocked` → stop and report. A human must run `unblock`.
4. If the current stage is `intake`:
   - With no idea in the arguments and no `docs/idea.md`, ask the user for the idea. This is the only question in the run.
   - Otherwise write `docs/idea.md` from `templates/idea.md`. Expand the user's idea faithfully. Where the user said nothing, fill the field with a clearly labelled assumption ("Assumption: …"). Then run `python3 scripts/orchestrator.py complete intake`. If `docs/idea.md` already exists, use it.
5. Before implementation starts, ensure the work is on a branch, not `main`: `git switch -c build/<app-slug>` if needed. Commit stage artifacts after each completed stage (`docs: complete <stage> stage`). Never push.

## 1. Stage loop
Repeat until the current stage is human-only, the workflow is completed, or a stage is blocked:

1. `python3 scripts/orchestrator.py next`. Read the stage, owner, artifacts, templates, standards and **Approval route**.
2. **Dispatch the worker subagent** named in `automation.subagents` for this stage (Agent tool, `subagent_type` = that name). Its prompt contains:
   - the stage name;
   - the `next` output;
   - "autopilot: do not ask the user; record assumptions";
   - "Read **every** template and standard listed by `next` in full before writing. Start each artifact from its template, keeping every section (write `N/A — <reason>` rather than deleting one). End your reply with a **Standards compliance** list: each listed standard → the rules you applied, with file/section evidence.";
   - on retries, the full findings from the last gate report.
   For **implementation**, see §2 instead.
3. When the worker returns, run `python3 scripts/orchestrator.py check <stage>`. If not all `ok`, send the problems back to the same worker (SendMessage) once. If still failing, treat it as a gate FAIL (step 5).
4. **Dispatch `gate-reviewer`** with the stage name and the worker's Standards compliance list. Wait for `docs/reports/gates/<stage>.md`.
5. If the report says `Result: FAIL`:
   - run `python3 scripts/orchestrator.py fail <stage> --reason "<top findings, one line>"`;
   - if the output says `blocked`, stop the loop and go to §3;
   - otherwise re-dispatch the worker with the findings (step 2), then review again.
6. If the report says `Result: PASS`:
   - **Approval route = auto** → `python3 scripts/orchestrator.py auto-approve <stage> --reviewer gate-reviewer --report docs/reports/gates/<stage>.md`, then `complete`.
   - **Approval route = none** → `complete` directly.
   - **Approval route = HUMAN** → stop the loop and go to §3.
   - Complete with `python3 scripts/orchestrator.py complete <stage> --evidence "<checks run + result summaries + gate report path>"`. For implementation and QA, the evidence must quote real test/build results.
7. Commit the stage's artifacts, then continue the loop.

Never run `approve`, `unblock` or `init --force`, and never edit `workflow/state.json`. Those are human-only and denied to you.

## 2. Implementation stage (Superpowers, task waves)
1. Read `specs/tasks.md`. Build the dependency order. Group tasks into **waves**: a wave holds the tasks whose dependencies are all done, starting with milestone M0 foundations.
2. For each wave, dispatch `implementer` with the task IDs: at most ~5 small tasks per dispatch, in order. Run waves sequentially, because integrating them is the risky part.
   - Parallel dispatch (several `implementer` agents in one message) is allowed only for tasks marked `[P]` whose file areas do not overlap. Use `isolation: "worktree"` for each, then merge the branches and run the full test suite before the next wave.
3. After each wave, run the constitution's test + lint + typecheck commands yourself. If they are red, send the output back to an implementer to fix before the next wave. Do not continue on red.
4. When all tasks are done, run the full constitution checks once more. Make sure `docs/reports/implementation-report.md` exists with real output. Then do the gate review (§1 steps 4–6).

## 3. Stop and report
Stop when:
- the next stage is human-only (by default `deployment`), or
- a stage is blocked, or
- the workflow is completed.

Then report to the user:
- **Stages completed**, each with its gate report path and approval type (auto/human).
- **What was built**: how to run it locally (from the constitution), key screens, and the design system (shadcn theme + Inter).
- **Evidence**: final test/coverage/E2E/axe/build results (quoted).
- **Assumptions** recorded across stages that the user should confirm.
- **Open defects / risks**, and checks not run (e.g. screen-reader tests) that need a human.
- **Next human action**, as exact commands. For example:
  `python3 scripts/orchestrator.py approve deployment --by "<name>"`, after the user has chosen a hosting target, so that deployment can proceed. Or `unblock <stage>`, with the reason.

Report outcomes faithfully. If something failed or was skipped, say so with the output.
