# /stage-gate

Self-review the active stage against its gate before asking for approval or completing it. Be adversarial: look for reasons the gate should **fail**.

1. Run `python3 scripts/orchestrator.py next` and `python3 scripts/orchestrator.py check`. Any artifact not `ok` → gate fails.
2. Open the gate checklist for this stage in `workflow/gates.md` and evaluate **every** item as pass / fail / not applicable, citing the file and section (or command output) that proves it.
3. Check traceability:
   - product → every PRD journey has a success metric and priority;
   - design → every PRD journey has screens with all states; tokens cover every semantic role used;
   - architecture → every NFR maps to a decision; every trust boundary has threats;
   - specification → every PRD requirement maps to ≥ 1 requirement with Gherkin criteria and ≥ 1 task;
   - implementation → every task done has RED/GREEN evidence; checks table has real output;
   - qa → every requirement verified; defects triaged; zero open blocker/critical;
   - deployment → staging verified; rollback procedure concrete.
4. Check the stage's standards (listed by `next`) for violations.
5. Output a gate summary:

```
Gate: <gate id>  Stage: <stage>  Result: PASS | FAIL
Artifacts: <list with ok/problem>
Checklist: <n passed> / <n total>; failures: <items>
Evidence: <commands + result summaries>
Open risks: <list>
Next: <"human approval needed: run approve …" | "complete with evidence" | "fix: …">
```

Never mark PASS on artifact existence alone. Do not run `approve`.
