"""Only freshly executed, complete technique evidence may advance the passing result."""
import importlib
import hashlib
from copy import deepcopy
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from argparse import Namespace
from contextlib import redirect_stderr, redirect_stdout
from unittest.mock import patch

AUDIT = Path(__file__).resolve().parents[1] / "audit"
sys.path.insert(0, str(AUDIT))
MODULE = "verify-techniques"


class VerificationTests(unittest.TestCase):
    def verifier(self):
        return importlib.import_module(MODULE)

    def test_plan_through_public_command_is_explicitly_unexecuted(self):
        result = subprocess.run([sys.executable, "-B", str(AUDIT / "backend-sync.py"), "verify-techniques",
                                 "--candidate", "target/debug/xuanyu-server.exe", "--plan", "--json"],
                                capture_output=True, encoding="utf-8")
        self.assertEqual(result.returncode, 0, result.stderr)
        plan = json.loads(result.stdout)
        self.assertFalse(plan["executed"])
        self.assertEqual(plan["desktopPredictiveSource"], "python-direct")
        self.assertEqual(set(plan["requiredSuites"]), {"http", "stateful", "sequences", "browser", "desktop",
                         "wasm", "skill", "historical", "source-packs", "http-behaviors", "behaviors"})

    def test_plan_can_select_the_complete_java_desktop_comparison(self):
        result = subprocess.run([sys.executable, "-B", str(AUDIT / "backend-sync.py"), "verify-techniques",
                                 "--candidate", "target/debug/xuanyu-server.exe", "--plan", "--suite", "desktop",
                                 "--desktop-predictive-java", "--json"], capture_output=True, encoding="utf-8")
        self.assertEqual(result.returncode, 0, result.stderr)
        plan = json.loads(result.stdout)
        self.assertFalse(plan["executed"])
        self.assertEqual(plan["desktopPredictiveSource"], "java-direct")

    def test_desktop_evidence_cannot_change_source_or_replace_full_scope_with_a_subset(self):
        evidence = self.verifier().evidence
        for report, requested in [({}, "java-direct"), ({"predictiveSource": "java-direct"}, "python-direct"),
                                  ({"predictiveSource": "java-direct", "selectedTargets": ["runtime:solararc/tauri"]}, "java-direct")]:
            with self.subTest(report=report, requested=requested), tempfile.TemporaryDirectory() as temp:
                folder = Path(temp)
                raw = folder / "desktop-observations.json"
                raw.write_text(json.dumps(report), encoding="utf-8")
                wrapper = {"evidence": {"report": str(raw), "reportSha256": hashlib.sha256(raw.read_bytes()).hexdigest(),
                                        "predictiveSource": report.get("predictiveSource", "python-direct")}}
                with self.assertRaisesRegex(ValueError, "another desktop scope"):
                    evidence.desktop_result(wrapper, None, "", {}, "", folder, requested)

    def test_fresh_child_exit_and_evidence_both_required_even_on_partial_failure(self):
        v = self.verifier()
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "report.json"
            path.write_text('{"status":"passed"}')
            with self.assertRaisesRegex(ValueError, "already exists"):
                v.run_report(["unused"], path, Path(temp), {})
            path.unlink()
            code = "import json,sys; json.dump({'status':'passed'},open(sys.argv[1],'x')); sys.exit(7)"
            evidence = v.run_report([sys.executable, "-c", code, str(path)], path, Path(temp), {})
            self.assertEqual(evidence["exitCode"], 7)
            self.assertEqual(evidence["data"], {"status": "passed"})
            self.assertEqual(v.final_status({"status": "passed"}, evidence["exitCode"]), "invalid")

    def test_case_verification_rejects_duplicate_missing_skipped_and_empty_execution(self):
        v = self.verifier()
        rows = [{"id": "a", "status": "passed"}, {"id": "b", "status": "failed"}]
        counts = {"collected": 2, "passed": 1, "failed": 1, "skipped": 0}
        v.check_cases(rows, ["a", "b"], counts)
        for actual, expected, total in [(rows, ["a", "c"], counts), (rows, ["a", "a"], counts),
                                        ([rows[0], rows[0]], ["a", "b"], counts),
                                        (rows, ["a", "b"], {**counts, "skipped": 1}), ([], [], {})]:
            with self.subTest(actual=actual, expected=expected, total=total), self.assertRaises(ValueError):
                v.check_cases(actual, expected, total)

    def test_page_model_evidence_is_bound_to_the_current_run_and_candidate(self):
        v = self.verifier()
        reference = {"sourceRoot": "C:/original/project", "referenceRevision": "a"*40, "checkoutHead": "b"*40}
        candidate = {"path": "C:/build/core.exe", "sha256": "c"*64}
        identity = {"pid": 12, "sha256": candidate["sha256"], "executablePath": candidate["path"]}
        upstream = {"java": {"pid": 13}, "python": {"pid": 14}}
        proof = {"referenceProof": {"checkout": reference}, "referenceIdentityBefore": upstream,
                 "referenceIdentityAfter": upstream, "candidateIdentityBefore": identity, "candidateIdentityAfter": identity}
        valid = {"schemaVersion": 1, "status": "passed", "runId": "same", "proof": proof}
        self.assertIsNone(v.check_page_model_receipt(valid, candidate, reference, "same"))
        for bad in ({**valid, "status": "blocked"}, {**valid, "runId": "stale"},
                    {**valid, "proof": {**proof, "candidateIdentityAfter": {}}},
                    {**valid, "proof": {**proof, "referenceIdentityAfter": {}}},
                    {**valid, "proof": {**proof, "referenceProof": {"checkout": {}}}}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                v.check_page_model_receipt(bad, candidate, reference, "same")

    def test_behavior_summary_is_recomputed_from_individual_current_obligations(self):
        v = self.verifier()
        report = {"source": {"status": "current", "referenceRevision": "r"},
                  "summary": {"applicable": 2, "verified": 2, "missing": 0, "failed": 0, "blocked": 0},
                  "obligations": [{"id": "a", "status": "verified"}, {"id": "b", "status": "missing"}]}
        with self.assertRaises(ValueError):
            v.behavior_result(report, "r")
        report["summary"].update(verified=1, missing=1)
        self.assertEqual(v.behavior_result(report, "r")["status"], "blocked")
        report["source"].update(referenceRevision="older")
        with self.assertRaises(ValueError):
            v.behavior_result(report, "r")

    def test_diagnostic_and_drift_cannot_promote_but_independent_results_survive(self):
        v = self.verifier()
        rows = [{"id": name, "status": "passed", "exitCode": 0} for name in v.SUITES]
        snap = {"candidate": {"sha256": "a"}, "workspace": {"sha256": "x"}, "problems": []}
        self.assertTrue(v.complete_result(rows, snap, snap))
        self.assertFalse(v.complete_result(rows, snap, {**snap, "workspace": {"sha256": "new"}}))
        self.assertFalse(v.complete_result(rows, {**snap, "problems": ["candidate missing"]}, snap))
        self.assertFalse(v.complete_result(rows[:-1], snap, snap))
        rows[0]["status"] = "failed"
        self.assertFalse(v.complete_result(rows, snap, snap))
        self.assertTrue(all(row["status"] == "passed" for row in rows[1:]))

    def test_ordered_replay_rejects_same_count_after_reordering(self):
        v = self.verifier()
        cases = [{"sourceId": "s", "caseId": key, "requestSha256": key * 64} for key in "ab"]
        plan = {"referenceRevision": "r", "sequences": {"g": cases}}
        rows = [{**r, "referenceSha256": "a" * 64, "candidateSha256": "b" * 64, "status": "passed",
                 "firstPaths": [], "differenceCount": 0} for r in cases]
        group = {"id": "g", "expected": 2, "observed": 2, "passed": 2, "failed": 0, "rows": rows,
                 "candidateIdentity": {"sha256": "c"}, "candidateIdentityAfterVerified": True}
        report = {"schema": "xuanyu-technique-sequences-v1", "referenceRevision": "r", "complete": True,
                  "status": "passed", "candidateSha256": "c", "runId": "this", "groups": [group],
                  "counts": {"passed": 2, "failed": 0, "skipped": 0, "collected": 2}}
        self.assertEqual(v.evidence.sequence_result(report, plan, "c", "r", "this")["status"], "passed")
        group["rows"] = list(reversed(rows))
        with self.assertRaises(ValueError):
            v.evidence.sequence_result(report, plan, "c", "r", "this")

    def test_consumer_aggregate_requires_all_orders_and_fresh_browser_workers(self):
        v = self.verifier()
        groups = {"eight": {}, "eleven": {}}
        cases = ("historical-pc", "babylon")
        components = {
            "independent": {"status": "passed", "candidate": {"pid": 1, "startTicks": "1"},
                            "orderedCases": cases},
            "eight": {"status": "passed", "candidate": {"pid": 2, "startTicks": "2"},
                      "caseIds": ["historical-pc", "babylon", "warm-up"]},
            "eleven": {"status": "passed", "candidate": {"pid": 3, "startTicks": "3"},
                        "caseIds": ["historical-pc", "another-chart"]},
        }
        self.assertEqual(v.evidence.consumer_suite_result("browser", groups, components)["status"], "passed")
        with self.assertRaisesRegex(ValueError, "groups"):
            v.evidence.consumer_suite_result("wasm", groups, components)
        offline = {**components, "offline-worker": {"status": "passed"}}
        self.assertEqual(v.evidence.consumer_suite_result("wasm", groups, offline)["status"], "passed")
        missing = {k: r for k, r in components.items() if k != "eleven"}
        with self.assertRaisesRegex(ValueError, "groups"):
            v.evidence.consumer_suite_result("browser", groups, missing)
        shared = deepcopy(components)
        shared["eleven"]["candidate"] = shared["eight"]["candidate"]
        with self.assertRaisesRegex(ValueError, "fresh"):
            v.evidence.consumer_suite_result("browser", groups, shared)
        wrong_context = deepcopy(components)
        wrong_context["eight"]["caseIds"].remove("babylon")
        with self.assertRaisesRegex(ValueError, "ordered"):
            v.evidence.consumer_suite_result("browser", groups, wrong_context)
        failed = deepcopy(components)
        failed["eleven"]["status"] = "failed"
        self.assertEqual(v.evidence.consumer_suite_result("browser", groups, failed)["status"], "failed")

    def test_local_comparisons_cannot_pass_with_only_a_status_or_missing_case(self):
        v = self.verifier()
        row = {"status": "pass", "inputSha256": "a" * 64, "expectedSha256": "b" * 64, "actualSha256": "b" * 64}
        self.assertEqual(v.evidence.check_comparison(row), "passed")
        for invalid in ({**row, "actualSha256": "c" * 64}, {"status": "pass"}, {**row, "status": "skip"}):
            with self.assertRaises(ValueError):
                v.evidence.check_comparison(invalid)

    def test_skill_gate_requires_released_runtime_and_recomputes_every_case(self):
        v = self.verifier()
        pilot = importlib.import_module("verify-skill-pilot")
        plan = pilot.inventory()
        digest = "a" * 64
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            inputs = {"checkout": temp, "reference": {"referenceRevision": "r"}}
            ref = {"python": {"pid": 11, "port": 18963}, "java": {"pid": 12, "port": 18962}}
            candidate = {"bridge": {"pid": 13, "command": "bridge.py --port 18960"},
                         "gateway": {"pid": 14, "port": 18961}}
            report = {"schemaVersion": 2, "runId": "now", "status": "passed", "referenceRevision": "r",
                      "referenceRoot": temp, "referenceProof": {"checkout": inputs["reference"]},
                      "referenceIdentityBefore": ref, "referenceIdentityAfter": ref,
                      "candidateIdentityBefore": candidate, "candidateIdentityAfter": candidate,
                      "gatewayOrigin": "http://127.0.0.1:18961", "releasedPorts": [18963, 18962, 18964, 18960, 18961],
                      "enginePin": {"sourceHash": digest}, "consumerExitCode": 0, "consumerTestsPassed": True,
                      "invalidSelectedRejected": True, "techniques": [], "recordings": []}

            def record(name):
                artifact = directory / name
                artifact.write_bytes(name.encode())
                report["recordings"].append({"file": name, "sha256": v.digest(artifact)})
                return name

            record("invalid-selected.json.gz")
            rows = {}
            for group in plan["techniques"]:
                cases = []
                for name in group["cases"]:
                    checks = dict.fromkeys(("sameInput", "fullOriginalResult", "selectedConsumer", "complete", "rawHashes",
                                            "enginePin", "sameRunExport", "referenceIdentity", "referenceTrace"), True)
                    if name in plan["exportCases"]:
                        checks["realFileExports"] = True
                        for suffix in ("-exports.json", ".txt", ".docx", ".pdf"):
                            record(name + suffix)
                    row = {"id": name, "status": "passed", "differenceCount": 0, "checks": checks,
                           "referenceFile": record(name + "-reference.json.gz"), "candidateFile": record(name + ".json.gz"),
                           "inputSha256": digest, "expectedSha256": digest, "actualSha256": digest}
                    rows[name] = row
                    cases.append(row)
                report["techniques"].append({"id": group["id"], "status": "passed", "cases": cases})

            def validate(data):
                return v.evidence.skill_result(data, plan, inputs, "now", directory)

            with patch.object(pilot, "assess", side_effect=lambda case, *_: rows[case["id"]]):
                self.assertEqual(validate(report)["status"], "passed")
                for broken in ([18963, 18962, 18960, 18961], [18963, 18962, 18964, 18964, 18961],
                               [18963, 18962, 18964, 18960, 18965]):
                    with self.subTest(released=broken), self.assertRaisesRegex(ValueError, "released"):
                        validate({**report, "releasedPorts": broken})
                with self.assertRaisesRegex(ValueError, "identity"):
                    validate({**report, "referenceIdentityAfter": {}})
                with self.assertRaisesRegex(ValueError, "export"):
                    validate({**report, "recordings": [x for x in report["recordings"] if x["file"] != "rizi-2-selected.pdf"]})
                forged = deepcopy(report)
                forged["techniques"][0]["cases"][0]["checks"].pop("referenceTrace")
                with self.assertRaisesRegex(ValueError, "recorded comparison"):
                    validate(forged)

    def test_full_run_preserves_pass_and_all_later_results_after_failure(self):
        v = self.verifier()
        with tempfile.TemporaryDirectory(dir=v.ROOT / "target") as temp:
            root = Path(temp)
            previous = {"runId": "previous validated run"}
            last_pass = root / "last-pass.json"
            v.atomic_json(last_pass, previous)
            args = Namespace(suite=None, candidate=Path("unused"), json=False, plan=False, desktop_predictive_java=False)
            snap = {"candidate": {"sha256": "aa"}, "reference": {"referenceRevision": "r"}, "problems": []}
            visited = []

            def measure(name, _options, _inputs, _run_id, directory, _index):
                visited.append(name)
                report = {"id": name, "exitCode": 4 if name == "http" else 0,
                        "status": "failed" if name == "http" else "passed"}
                if name in {"stateful", "sequences", "skill"}:
                    receipt = directory / "report.json"
                    directory.mkdir()
                    v.atomic_json(receipt, report)
                    report.update(report=str(receipt), reportSha256=v.active.audit.sha256(receipt.read_bytes()))
                return report

            with patch.object(v, "snapshot", return_value=snap), patch.object(v, "run_suite", side_effect=measure), \
                    patch.object(v.active.server, "WORKFLOW_RUNS", root / "runs"), \
                    patch.object(v, "LATEST", root / "latest.json"), patch.object(v, "LAST_PASS", last_pass), \
                    redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
                self.assertEqual(v.run(args), 1)
            self.assertEqual(visited, list(v.SUITES))
            report = json.loads((root / "latest.json").read_bytes())
            self.assertEqual(report["suites"][-1]["status"], "passed")
            self.assertEqual(report["suites"][0]["exitCode"], 4)
            self.assertEqual(json.loads(last_pass.read_bytes()), previous)
            index = json.loads((Path(report["evidenceDirectory"]) / "evidence-index.json").read_bytes())
            self.assertEqual([row["collector"] for row in index["reports"]], ["skill"])

    @unittest.skipUnless(sys.platform == "win32", "the stateful adapter uses the Windows process supervisor")
    def test_technique_stateful_scope_collects_both_groups_without_system_probe_fixtures(self):
        import shutil
        root = AUDIT.parents[1]
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            for rel in ("rust/xuanyu-service/test-data/bazi-pattern-source.json", "rust/xuanyu-service/test-data/archive-http-source.json",
                        "rust/xuanyu-service/test-data/archive-backup-source.json", "scripts/audit/manifests/backend-active-release.json",
                        "docs/verification/reference-backend-inventory.json"):
                dest = directory / rel
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(root / rel, dest)
            script = """
                import {runStatefulGate} from './scripts/reference-test-workflow/adapters/reference-stateful.mjs';
                const root = process.argv[1];
                console.log(JSON.stringify(await runStatefulGate({root,outputDir:root,techniquesOnly:true,
                    candidate:{binary:'unused',sha256:'unused'},timeoutMs:1000})));
            """
            process = subprocess.run(["node", "--input-type=module", "-e", script, str(directory)], cwd=root,
                                     capture_output=True, encoding="utf-8")
            self.assertEqual(process.returncode, 0, process.stderr)
            result = json.loads(process.stdout)
            self.assertEqual(result["status"], "blocked")
            self.assertEqual([g["id"] for g in result["replays"]], ["bazi-pattern", "archives"])


if __name__ == "__main__":
    unittest.main()
