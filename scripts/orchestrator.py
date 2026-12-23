#!/usr/bin/env python3
"""Local workflow state and gate manager. It does not run AI agents.

Stage configuration lives in workflow/workflow.yaml; state lives in workflow/state.json.
Human-only actions (approve, unblock) require an interactive terminal so that a coding
agent running commands non-interactively cannot approve its own work.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import yaml

DEFAULT_ROOT = Path(__file__).resolve().parents[1]
PLACEHOLDER = re.compile(r"\{\{[^{}\n]+\}\}")
DEFAULT_MAX_RETRIES = 3
MIN_EVIDENCE_CHARS = 10


class WorkflowError(Exception):
    """Raised when a command violates a gate or the workflow rules."""


def is_interactive() -> bool:
    return sys.stdin.isatty() and sys.stdout.isatty()


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def new_stage_state() -> dict:
    return {
        "status": "pending",
        "approved": False,
        "approved_by": None,
        "approved_at": None,
        "approval_type": None,
        "gate_report": None,
        "attempts": 0,
        "artifacts": [],
        "evidence": [],
    }


class Workflow:
    def __init__(self, root: Path = DEFAULT_ROOT):
        self.root = Path(root)
        self.config_path = self.root / "workflow" / "workflow.yaml"
        self.state_path = self.root / "workflow" / "state.json"
        self.config = yaml.safe_load(self.config_path.read_text(encoding="utf-8"))
        self.stages = {s["id"]: s for s in self.config["stages"]}
        self.order = [s["id"] for s in self.config["stages"]]
        policy = self.config.get("policy") or {}
        self.max_retries = int(policy.get("max_retries", DEFAULT_MAX_RETRIES))
        self.automation = self.config.get("automation") or {}

    # --- state io --------------------------------------------------------

    def load(self) -> dict:
        if not self.state_path.exists():
            raise WorkflowError("workflow/state.json missing. Run: orchestrator.py init")
        state = json.loads(self.state_path.read_text(encoding="utf-8"))
        if list(state.get("stages", {})) != self.order:
            raise WorkflowError(
                "workflow/state.json does not match the stages in workflow.yaml "
                f"(state: {list(state.get('stages', {}))}). "
                "A human must reset it: orchestrator.py init --force"
            )
        return state

    def save(self, state: dict) -> None:
        self.state_path.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")

    def log(self, state: dict, event: str, stage: str, **extra) -> None:
        state["history"].append({"time": now(), "event": event, "stage": stage, **extra})

    def stage_cfg(self, stage: str) -> dict:
        if stage not in self.stages:
            raise WorkflowError(f"Unknown stage: {stage}")
        return self.stages[stage]

    # --- commands --------------------------------------------------------

    def init(self, force: bool = False) -> None:
        if self.state_path.exists() and not force:
            raise WorkflowError("workflow/state.json already exists. Use --force to reset it.")
        state = {
            "workflow": self.config["name"],
            "version": str(self.config.get("version", "")),
            "current_stage": self.order[0],
            "status": "not_started",
            "cycle": 1,
            "stages": {sid: new_stage_state() for sid in self.order},
            "history": [],
        }
        self.log(state, "init", self.order[0])
        self.save(state)

    def validate(self) -> list[str]:
        problems: list[str] = []
        seen: list[str] = []
        for sid in self.order:
            cfg = self.stages[sid]
            for dep in cfg.get("depends_on", []):
                if dep not in seen:
                    problems.append(f"{sid}: depends_on '{dep}' is unknown or not earlier in order")
            for rel in cfg.get("templates", []) + cfg.get("standards", []):
                if not (self.root / rel).exists():
                    problems.append(f"{sid}: referenced file missing: {rel}")
            for target in cfg.get("route_targets", []):
                if target not in self.stages:
                    problems.append(f"{sid}: route target '{target}' is unknown")
            if cfg.get("approval", "none") not in {"none", "human"}:
                problems.append(f"{sid}: approval must be 'none' or 'human'")
            seen.append(sid)
        if len(set(self.order)) != len(self.order):
            problems.append("duplicate stage ids")
        return problems + self._validate_automation()

    def _validate_automation(self) -> list[str]:
        problems: list[str] = []
        auto = set(self.automation.get("auto_approve_stages", []))
        human_only = set(self.automation.get("human_only_stages", []))
        for sid in sorted(auto | human_only):
            if sid not in self.stages:
                problems.append(f"automation: unknown stage '{sid}'")
        for sid in sorted(auto & human_only):
            problems.append(f"automation: '{sid}' is human-only and cannot be auto-approved")
        for sid in sorted(auto):
            if sid in self.stages and self.stages[sid].get("approval") != "human":
                problems.append(f"automation: '{sid}' has no approval gate to auto-approve")
        if self.automation.get("mode", "manual") not in {"manual", "autopilot"}:
            problems.append("automation.mode must be 'manual' or 'autopilot'")
        return problems

    def check(self, stage: str) -> list[tuple[str, str]]:
        return [(rel, self._check_artifact(rel)) for rel in self.stage_cfg(stage)["outputs"]]

    def _check_artifact(self, rel: str) -> str:
        path = self.root / rel
        if rel.endswith("/"):
            if not path.is_dir():
                return "missing directory"
            return "ok" if any(path.rglob("*.md")) else "empty directory (no .md files)"
        if not path.is_file():
            return "missing"
        text = path.read_text(encoding="utf-8")
        if not text.strip():
            return "empty file"
        found = PLACEHOLDER.findall(text)
        if found:
            return f"unfilled placeholder(s): {', '.join(sorted(set(found))[:3])}"
        if path.suffix == ".json":
            try:
                json.loads(text)
            except json.JSONDecodeError as exc:
                return f"invalid JSON: {exc.msg} (line {exc.lineno})"
        return "ok"

    def _artifacts_ok(self, stage: str) -> tuple[bool, list[str]]:
        bad = [f"{rel}: {res}" for rel, res in self.check(stage) if res != "ok"]
        return (not bad, bad)

    def start(self, idea_text: str | None = None, idea_file: Path | None = None) -> bool:
        if idea_file is not None:
            idea_text = Path(idea_file).read_text(encoding="utf-8")
        if not idea_text or not idea_text.strip():
            raise WorkflowError("Provide --idea-file PATH or --idea TEXT.")
        out = self.root / "docs" / "idea.md"
        if out.exists():
            raise WorkflowError("docs/idea.md already exists; edit it, then run: complete intake")
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(idea_text.strip() + "\n", encoding="utf-8")
        state = self.load()
        state["status"] = "in_progress"
        state["stages"]["intake"]["status"] = "in_progress"
        self.log(state, "start", "intake")
        self.save(state)
        ok, _ = self._artifacts_ok("intake")
        if ok:
            self.complete("intake", evidence="Idea file created and contains no placeholders.")
        return ok

    def _require_human(self, action: str) -> None:
        if not is_interactive():
            raise WorkflowError(
                f"'{action}' must be run by a human in an interactive terminal; "
                "agents may not record approvals."
            )

    def approve(self, stage: str, by: str, note: str = "") -> None:
        cfg = self.stage_cfg(stage)
        if cfg.get("approval", "none") != "human":
            raise WorkflowError(f"Stage '{stage}' does not take human approval.")
        if not by.strip():
            raise WorkflowError("--by NAME is required.")
        self._require_human("approve")
        ok, bad = self._artifacts_ok(stage)
        if not ok:
            raise WorkflowError("Cannot approve; artifacts fail checks:\n- " + "\n- ".join(bad))
        answer = input(f"Approve stage '{stage}' as {by}? Type 'yes' to confirm: ")
        if answer.strip().lower() != "yes":
            raise WorkflowError("Approval cancelled.")
        self._record_approval(stage, by.strip(), "human", None, note)

    def _record_approval(self, stage: str, by: str, kind: str, report: str | None, note: str = "") -> None:
        state = self.load()
        state["stages"][stage].update(
            approved=True, approved_by=by, approved_at=now(), approval_type=kind, gate_report=report)
        self.log(state, "approved", stage, by=by, kind=kind, report=report, note=note.strip())
        self.save(state)

    def auto_approve(self, stage: str, reviewer: str, report: str) -> None:
        """Approve a gate from an independent reviewer's PASS report, only when autopilot allows it."""
        self.stage_cfg(stage)
        if self.automation.get("mode") != "autopilot":
            raise WorkflowError("Autopilot is off (automation.mode in workflow.yaml); a human must approve.")
        if stage in self.automation.get("human_only_stages", []) or \
                stage not in self.automation.get("auto_approve_stages", []):
            raise WorkflowError(f"Stage '{stage}' is not auto-approvable; a human must approve it.")
        if not reviewer.strip():
            raise WorkflowError("--reviewer NAME is required.")
        self._assert_pass_report(stage, report)
        ok, bad = self._artifacts_ok(stage)
        if not ok:
            raise WorkflowError("Cannot approve; artifacts fail checks:\n- " + "\n- ".join(bad))
        self._record_approval(stage, f"auto:{reviewer.strip()}", "auto", report)

    def _assert_pass_report(self, stage: str, report: str) -> None:
        path = (self.root / report).resolve()
        if not path.is_relative_to(self.root.resolve()):
            raise WorkflowError("Gate report must be inside the repository.")
        if not path.is_file():
            raise WorkflowError(f"Gate report not found: {report}")
        text = path.read_text(encoding="utf-8")
        verdict = re.search(rf"Stage:\s*{re.escape(stage)}\b.*Result:\s*PASS\b", text)
        if not verdict or PLACEHOLDER.search(text):
            raise WorkflowError(f"Gate report must contain 'Stage: {stage} ... Result: PASS' and no placeholders.")

    def complete(self, stage: str, evidence: str = "") -> str:
        cfg = self.stage_cfg(stage)
        state = self.load()
        item = state["stages"][stage]
        self._assert_can_complete(stage, cfg, state, evidence)
        item.update(status="completed", artifacts=list(cfg["outputs"]))
        item["evidence"].append({"time": now(), "text": evidence.strip() or "Artifacts verified."})
        self.log(state, "completed", stage, evidence=evidence.strip())
        idx = self.order.index(stage)
        if idx + 1 < len(self.order):
            nxt = self.order[idx + 1]
            state["current_stage"] = nxt
            state["stages"][nxt]["status"] = "in_progress"
        else:
            state["status"] = "completed"
        self.save(state)
        return state["current_stage"]

    def _assert_can_complete(self, stage: str, cfg: dict, state: dict, evidence: str) -> None:
        item = state["stages"][stage]
        if state["current_stage"] != stage:
            raise WorkflowError(f"Current stage is {state['current_stage']}; cannot complete {stage}.")
        if item["status"] == "blocked":
            raise WorkflowError(f"Stage '{stage}' is blocked after repeated failures. Human must run: unblock {stage}")
        pending = [d for d in cfg.get("depends_on", []) if state["stages"][d]["status"] != "completed"]
        if pending:
            raise WorkflowError(f"Dependencies not completed: {', '.join(pending)}")
        ok, bad = self._artifacts_ok(stage)
        if not ok:
            raise WorkflowError("Artifacts fail checks:\n- " + "\n- ".join(bad))
        if cfg.get("approval") == "human" and not item["approved"]:
            raise WorkflowError(f"Human approval required. A human must run: approve {stage} --by NAME")
        if cfg.get("evidence_required") and len(evidence.strip()) < MIN_EVIDENCE_CHARS:
            raise WorkflowError("Provide --evidence describing checks actually run and their results.")

    def fail(self, stage: str, reason: str) -> str:
        self.stage_cfg(stage)
        if not reason.strip():
            raise WorkflowError("--reason is required.")
        state = self.load()
        item = state["stages"][stage]
        item["attempts"] += 1
        item["status"] = "blocked" if item["attempts"] >= self.max_retries else "failed"
        self.log(state, "failed", stage, reason=reason.strip(), attempts=item["attempts"])
        self.save(state)
        return item["status"]

    def unblock(self, stage: str, by: str, note: str = "") -> None:
        self.stage_cfg(stage)
        self._require_human("unblock")
        state = self.load()
        item = state["stages"][stage]
        item.update(status="in_progress", attempts=0)
        self.log(state, "unblocked", stage, by=by.strip(), note=note.strip())
        self.save(state)

    def route(self, target: str, change: str) -> None:
        state = self.load()
        current = state["current_stage"]
        cfg = self.stage_cfg(current)
        if target not in cfg.get("route_targets", []):
            raise WorkflowError(f"'{target}' is not a route target of stage '{current}'.")
        if not state["stages"][current]["approved"]:
            raise WorkflowError(f"Change must be approved first. A human must run: approve {current} --by NAME")
        if not change.strip():
            raise WorkflowError("--change NAME is required.")
        for sid in self.order[self.order.index(target):]:
            state["stages"][sid] = new_stage_state()
        state["stages"][target]["status"] = "in_progress"
        state["current_stage"] = target
        state["status"] = "in_progress"
        state["cycle"] = state.get("cycle", 1) + 1
        self.log(state, "routed", target, change=change.strip(), from_stage=current)
        self.save(state)

    # --- reporting -------------------------------------------------------

    def status_lines(self) -> list[str]:
        state = self.load()
        lines = [f"Workflow: {state['workflow']} | cycle {state.get('cycle', 1)} | "
                 f"status: {state['status']} | current: {state['current_stage']}"]
        for sid in self.order:
            item, cfg = state["stages"][sid], self.stages[sid]
            mark = "✓" if item["status"] == "completed" else "→" if sid == state["current_stage"] else "·"
            approval = ""
            if cfg.get("approval") == "human":
                pending = "auto-approve on PASS" if self.approval_route(sid).startswith("auto") \
                    else "needs human approval"
                approval = f"approved by {item['approved_by']}" if item["approved"] else pending
            lines.append(f"{mark} {sid:15} {item['status']:12} {cfg['owner']:12} {approval}")
        return lines

    def approval_route(self, stage: str) -> str:
        if self.stages[stage].get("approval") != "human":
            return "none"
        auto = self.automation
        if auto.get("mode") == "autopilot" and stage in auto.get("auto_approve_stages", []) \
                and stage not in auto.get("human_only_stages", []):
            return f"auto — gate-reviewer PASS report → auto-approve {stage}"
        return f"HUMAN — stop and ask the user to run: approve {stage} --by NAME"

    def next_lines(self) -> list[str]:
        state = self.load()
        sid = state["current_stage"]
        cfg, item = self.stages[sid], state["stages"][sid]
        roles = f" ({', '.join(cfg['roles'])})" if cfg.get("roles") else ""
        lines = [f"Active stage: {sid} — {cfg.get('title', sid)}",
                 f"Owner: {cfg['owner']}{roles} | status: {item['status']} | attempts: {item['attempts']}",
                 f"Gate: {cfg['gate']} | approval: {cfg.get('approval', 'none')} | "
                 f"evidence required: {bool(cfg.get('evidence_required'))}",
                 f"Approval route: {self.approval_route(sid)}", "", "Artifacts:"]
        lines += [f"  [{'x' if res == 'ok' else ' '}] {rel} — {res}" for rel, res in self.check(sid)]
        if cfg.get("templates"):
            lines += ["", "Templates:"] + [f"  - {t}" for t in cfg["templates"]]
        if cfg.get("standards"):
            lines += ["", "Standards to follow:"] + [f"  - {s}" for s in cfg["standards"]]
        return lines


# --- CLI -----------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Master AI workflow state and gate manager")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("init", help="create workflow/state.json from workflow.yaml")
    p.add_argument("--force", action="store_true")
    sub.add_parser("status", help="show all stages")
    sub.add_parser("next", help="brief for the active stage")
    sub.add_parser("validate", help="check workflow.yaml consistency")
    p = sub.add_parser("check", help="check artifacts of a stage (default: active)")
    p.add_argument("stage", nargs="?")
    p = sub.add_parser("start", help="save the idea and run intake")
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument("--idea-file", type=Path)
    g.add_argument("--idea")
    stage_cmds = {
        "approve": ("HUMAN ONLY: record approval", {"--by": True, "--note": False}),
        "auto-approve": ("autopilot only: approve from a PASS gate report",
                         {"--reviewer": True, "--report": True}),
        "complete": ("complete the active stage after gate checks", {"--evidence": False}),
        "fail": ("record a failed gate attempt", {"--reason": True}),
        "unblock": ("HUMAN ONLY: reset a blocked stage", {"--by": True, "--note": False}),
        "route": ("after an approved change, reopen a stage", {"--change": True}),
    }
    for name, (help_text, options) in stage_cmds.items():
        p = sub.add_parser(name, help=help_text)
        p.add_argument("stage")
        for opt, required in options.items():
            p.add_argument(opt, required=required, default="")
    return parser


def cmd_check(args: argparse.Namespace, wf: Workflow) -> int:
    results = wf.check(args.stage or wf.load()["current_stage"])
    for rel, res in results:
        print(f"[{'x' if res == 'ok' else ' '}] {rel} — {res}")
    return 0 if all(res == "ok" for _, res in results) else 1


def cmd_validate(_args: argparse.Namespace, wf: Workflow) -> int:
    problems = wf.validate()
    print("\n".join(problems) if problems else "workflow.yaml OK")
    return 1 if problems else 0


def cmd_start(args: argparse.Namespace, wf: Workflow) -> int:
    done = wf.start(idea_text=args.idea, idea_file=args.idea_file)
    print("Intake completed. Next: product." if done else
          "docs/idea.md saved but incomplete; fill it, then run: complete intake")
    return 0


def say(fn, message):
    """Wrap a side-effect command so it prints a message and returns exit code 0."""
    def runner(args: argparse.Namespace, wf: Workflow) -> int:
        result = fn(args, wf)
        print(message(args, result))
        return 0
    return runner


COMMANDS = {
    "init": say(lambda a, w: w.init(force=a.force), lambda a, r: "State initialised."),
    "status": say(lambda a, w: w.status_lines(), lambda a, r: "\n".join(r)),
    "next": say(lambda a, w: w.next_lines(), lambda a, r: "\n".join(r)),
    "validate": cmd_validate,
    "check": cmd_check,
    "start": cmd_start,
    "approve": say(lambda a, w: w.approve(a.stage, by=a.by, note=a.note),
                   lambda a, r: f"Approval recorded for {a.stage}."),
    "auto-approve": say(lambda a, w: w.auto_approve(a.stage, reviewer=a.reviewer, report=a.report),
                        lambda a, r: f"Auto-approval recorded for {a.stage} from {a.report}."),
    "complete": say(lambda a, w: w.complete(a.stage, a.evidence),
                    lambda a, r: f"Completed {a.stage}. Next: {r}"),
    "fail": say(lambda a, w: w.fail(a.stage, a.reason),
                lambda a, r: f"Recorded failure for {a.stage}; status: {r}"),
    "unblock": say(lambda a, w: w.unblock(a.stage, by=a.by, note=a.note),
                   lambda a, r: f"{a.stage} unblocked."),
    "route": say(lambda a, w: w.route(a.stage, change=a.change),
                 lambda a, r: f"Routed change to {a.stage}."),
}


def run(args: argparse.Namespace, wf: Workflow) -> int:
    return COMMANDS[args.cmd](args, wf)


def main(argv: list[str] | None = None, root: Path = DEFAULT_ROOT) -> int:
    args = build_parser().parse_args(argv)
    try:
        return run(args, Workflow(root))
    except WorkflowError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
