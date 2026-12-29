# /change-request

Handle a new feature or change for a product that has completed deployment (maintenance stage, owned by OpenSpec).

1. Confirm `python3 scripts/orchestrator.py status` shows `maintenance` as current. If not, finish the current cycle first or explain why the change must wait.
2. Use OpenSpec's installed skills/commands to create the proposal (e.g. the `openspec-propose` skill if available). Ensure the result lives under `openspec/changes/<change-name>/` and covers every section of `templates/change-proposal.md`.
3. Determine the **route**: the earliest stage whose approved artifact must change
   (`product` → scope; `design` → UX/DS/tokens; `architecture` → stack/data/security; `specification` → requirements/tasks only; `implementation` → code-only fix within existing spec).
4. Run `python3 scripts/orchestrator.py check maintenance` and `/stage-gate`.
5. Ask the user to approve in their terminal: `python3 scripts/orchestrator.py approve maintenance --by "<name>"`.
6. After approval: `python3 scripts/orchestrator.py route <stage> --change <change-name>`. This reopens that stage and resets all later stages for a new cycle.
7. Continue with `/build-app`. Update — never silently overwrite — approved artifacts; note the change name in each artifact's changelog/approval table.
8. When the cycle completes, archive the change with OpenSpec's archive flow.
