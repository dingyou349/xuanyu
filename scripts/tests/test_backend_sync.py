"""Incremental selection keeps shared dependencies, unknown paths and manual gates visible."""
import importlib
import sys
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audit"))
sync = importlib.import_module("backend-sync")
recording = importlib.import_module("backend-recording-plan")

FORMULA = "rust/xuanyu-contract/src/reference_techniques/formula"
STATE = "rust/xuanyu-service/src/reference_techniques/bazi_pattern.rs"


class BackendSyncTests(unittest.TestCase):
    def setUp(self):
        def row(source, engine, **policy):
            return {"id": source, "implementation": {"status": "identified", "engine": [{"path": engine}], **policy}}
        self.rows = [row("calculate", FORMULA + ".rs"), row("another", "rust/xuanyu-western/example.rs"),
                     row("stored", STATE, replayMode="stateful-http"), row("manual", "manual.rs", status="out-of-scope")]

    def test_formula_submodule_selects_all_owners_of_its_private_module(self):
        result = sync.local_plan(self.rows, [FORMULA + "/probability.rs", FORMULA + ".rs"])
        self.assertEqual(result["selection"], {"technique": ["calculate"], "stateful": [], "manual": []})
        self.assertEqual(result["firstSources"], ["calculate"])
        self.assertEqual(result["reviewPaths"], [])

    def test_unknown_runtime_or_shared_ephemeris_expands_union(self):
        for path, reason in [("rust/unmapped/new.rs", "unmapped"), ("rust/xuanyu-ephe/src/lib.rs", "shared-runtime"),
                             ("Cargo.lock", "shared-runtime")]:
            result = sync.local_plan(self.rows, [FORMULA + ".rs", path])
            self.assertEqual(result["selection"], {"technique": ["another", "calculate"], "stateful": ["stored"],
                                                  "manual": ["manual"]})
            self.assertIn({"path": path, "rule": reason}, result["reasons"])
            self.assertEqual(path in result["reviewPaths"], reason == "unmapped")

    def test_documentation_and_stateful_changes_do_not_trigger_unrelated_compute_cases(self):
        empty = sync.local_plan(self.rows, ["docs/agents/testing.md"])
        self.assertEqual(empty["selection"], {"technique": [], "stateful": [], "manual": []})
        self.assertEqual(sync.run_local(empty, Path("unused")), 0)
        result = sync.local_plan(self.rows, [STATE, "manual.rs"])
        self.assertEqual(result["selection"], {"technique": [], "stateful": ["stored"], "manual": ["manual"]})
        manual = sync.local_plan(self.rows, ["manual.rs"])
        self.assertNotEqual(sync.run_local(manual, Path("unused")), 0)

    def test_explicit_paths_cannot_escape_workspace(self):
        with self.assertRaises(ValueError):
            sync.local_paths(["../another-repo/rust/source.rs"], None)

    def test_developer_execution_uses_the_gate_exit_instead_of_a_full_workflow_exit(self):
        result = sync.local_plan(self.rows, [FORMULA + "/probability.rs", STATE])
        for reference_status, expected in [(0, 0), (1, 1)]:
            with self.subTest(reference_status=reference_status), \
                    patch.object(sync.Path, "resolve", return_value=Path("candidate.exe")), \
                    patch.object(sync.Path, "open"), \
                    patch.object(sync.hashlib, "file_digest", return_value=Mock(hexdigest=lambda: "a" * 64)), \
                    patch.object(sync.active.server, "verify_candidate_binary"), \
                    patch.object(sync, "run_stateful_dev", return_value=0) as stateful, \
                    patch.object(sync.subprocess, "run", return_value=Mock(returncode=reference_status)) as run:
                self.assertEqual(sync.run_local(result, Path("candidate.exe"), 19831), expected)
                argv = run.call_args.args[0]
                self.assertIn("--direct", argv)
                self.assertEqual(argv[-4:], ["--port", "19831", "--source-id", "calculate"])
                stateful.assert_called_once_with(Path("candidate.exe"), "a" * 64)

    def test_paired_consumer_accepts_only_workspace_capture_and_output_directories(self):
        with patch.object(sync.Path, "resolve", autospec=True, side_effect=lambda file, **_: file):
            target = sync.ROOT / "target"
            self.assertEqual(sync.consumer_directory(target / "pair"), target / "pair")
            for path in (sync.ROOT / ".data" / "capture", target, target.parent):
                with self.subTest(path=path), self.assertRaisesRegex(ValueError, "workspace target"):
                    sync.consumer_directory(path)

    def test_developer_replay_uses_pinned_target_cases_only(self):
        result = sync.local_plan(self.rows, [FORMULA + "/probability.rs", STATE])
        proof = (Path("target/new/comparison.json"), "c" * 64)
        coverage = {"entries": [{"sourceId": "calculate", "cases": ["one", "two"]}]}
        counts = sync.active_case_counts({}, ["calculate"], coverage=coverage)
        self.assertEqual(counts["count"], 2)
        with (patch.object(sync.Path, "resolve", return_value=Path("candidate.exe")),
              patch.object(sync.Path, "open"),
              patch.object(sync.hashlib, "file_digest", return_value=Mock(hexdigest=lambda: "a" * 64)),
              patch.object(sync.active.server, "verify_candidate_binary"),
              patch.object(sync, "run_stateful_dev") as stateful,
              patch.object(sync.subprocess, "run", return_value=Mock(returncode=0)) as run):
            self.assertEqual(sync.run_local(result, Path("candidate.exe"), 19831, projection=proof), 1)
            argv = run.call_args.args[0]
            self.assertNotIn("--recorded-reference", argv)
            self.assertEqual(argv[argv.index("--target-projection") + 1], str(proof[0]))
            self.assertEqual(argv[argv.index("--target-projection-sha256") + 1], proof[1])
            self.assertEqual(argv[-2:], ["--source-id", "calculate"])
            stateful.assert_not_called()

    def test_pending_selection_reuses_only_unchanged_source_ownership(self):
        source = {"id": "calculate", "language": "java", "paths": ["/calc"], "symbol": "Calc.run", "mapping": "post"}
        first = {**source, "implementation": {"status": "identified"}}
        changed = {**first, "id": "moved", "paths": ["/new"]}
        reviewed = {**source, "implementation": self.rows[0]["implementation"]}
        old_path = {**reviewed, "id": "moved"}
        inventory = sync.with_reviewed_owners({"entries": [first, changed]}, {"entries": [reviewed, old_path]})
        self.assertEqual(sync.local_plan(inventory["entries"], [FORMULA + "/probability.rs"])["firstSources"], ["calculate"])
        self.assertNotIn("engine", inventory["entries"][1]["implementation"])

    def test_ordered_trace_can_target_the_complete_paired_reference(self):
        proof = Path("target/new/comparison.json")
        pin = "c" * 64
        with (patch.object(sys, "argv", ["backend-sync.py", "trace", "calculate", "nondefault",
                                        "--target-projection", str(proof), "--target-projection-sha256", pin, "--plan"]),
              patch.object(sync.subprocess, "run", return_value=Mock(returncode=0)) as run):
            self.assertEqual(sync.main(), 0)
        argv = run.call_args.args[0]
        self.assertEqual(argv[-5:], ["--target-projection", str(proof), "--target-projection-sha256", pin, "--prepare-only"])
        self.assertNotIn("--recorded-reference", argv)

    def test_counts_only_existing_cases_in_the_pinned_active_release(self):
        coverage = {"entries": [{"sourceId": "one", "cases": ["a", "b"]}, {"sourceId": "other", "cases": ["c"]}]}
        with patch.object(sync.active, "effective_coverage", return_value=coverage):
            counts = sync.active_case_counts({}, ["one", "new"])
        self.assertEqual(counts, {"available": True, "count": 2, "bySource": {"one": 2}, "unrecorded": ["new"]})
        with patch.object(sync.active, "effective_coverage", side_effect=FileNotFoundError("missing")):
            self.assertFalse(sync.active_case_counts({}, ["one"])["available"])
        with patch.object(sync.active, "effective_coverage", side_effect=ValueError("digest")):
            with self.assertRaisesRegex(ValueError, "digest"):
                sync.active_case_counts({}, ["one"])

    def test_ui_only_and_test_only_reference_updates_remain_actionable(self):
        plan = {"selection": {"technique": [], "stateful": [], "manual": []},
                "addedSources": [], "removedSources": [], "unclassifiedSources": [],
                "workingTreePaths": [], "consumerPaths": [], "testChanges": [], "reviewPaths": []}
        self.assertEqual(sync.upstream_actions(plan), ["reuse-recordings"])
        plan.update(consumerPaths=["astrostudyui/src/read-chart.js"], testChanges=[{"status": "D"}])
        self.assertEqual(set(sync.upstream_actions(plan)), {"review-upstream-tests", "verify-final-consumers"})
        plan["removedSources"] = ["retired-method"]
        self.assertIn("review-source-registry", sync.upstream_actions(plan))

    def test_reviewed_java_controller_changes_select_its_own_endpoints(self):
        controller = "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/CalcController.java"
        rows = [{"id": "calc-" + name, "symbol": "CalcController." + name, "source": {"path": controller},
                 "language": "java"} for name in ("formula", "calculate", "azimuth", "cotrans")]
        rows.append({"id": "other", "symbol": "Other.run", "source": {"path": "Other.java"}, "language": "java"})
        impact = sync.catalogue.upgrade_impact([controller], rows)
        self.assertEqual(impact["backendReplaySources"], sorted(row["id"] for row in rows[:-1]))
        shared = sync.catalogue.upgrade_impact([controller, "astrostudysrv/astrostudy/pom.xml"], rows)
        self.assertIn("other", shared["backendReplaySources"])

    def test_incremental_recording_plan_keeps_capture_kinds_cases_and_new_sources_separate(self):
        def source(source_id, kind, *cases):
            return {"sourceId": source_id, "referenceKind": kind, "referenceEndpoint": "/" + source_id,
                    "cases": [{"id": name, "scenarios": ["default"]} for name in cases]}

        plan = {"sourceRoot": "C:/reference/project", "target": "target-revision", "testChanges": [],
                "selection": {"technique": ["python", "java", "unrecorded"], "stateful": ["stored"], "manual": ["manual"]},
                "firstSources": ["java"], "addedSources": ["added"], "removedSources": ["removed"],
                "unclassifiedSources": ["unknown"], "workingTreePaths": [], "consumerPaths": []}
        seeded = {"entries": [source("python", "python-direct", "normal"), source("irrelevant", "java-direct", "same"),
                              source("java", "java-direct", "before", "after")]}
        inputs = {"inventory": "target/pinned inventory.json", "coverage": "target/pinned coverage.json"}
        result = recording.recording_work(plan, seeded, "active-revision", inputs=inputs)
        self.assertEqual(result["seedRevision"], "active-revision")
        self.assertEqual(result["targetRevision"], "target-revision")
        self.assertEqual(result["caseCount"], 3)
        self.assertEqual(result["statefulSources"], ["stored"])
        self.assertEqual(result["manualSources"], ["manual"])
        self.assertEqual(result["sourceReview"], {"added": ["added"], "removed": ["removed"],
                                                  "unclassified": ["unknown"], "missingSeeds": ["unrecorded"]})
        batches = result["batches"]
        self.assertEqual([row["referenceKind"] for row in batches], ["java-direct", "python-direct"])
        self.assertEqual(batches[0]["sources"], [{"sourceId": "java", "endpoint": "/java", "priority": "direct",
                                                "caseIds": ["before", "after"]}])
        self.assertEqual(batches[1]["sources"][0]["priority"], "dependency")
        argv = batches[0]["recordPlanArgv"]
        self.assertIn("target-revision", argv)
        self.assertIn("target/pinned inventory.json", argv)
        self.assertEqual(argv[-2:], ["--source-id", "java"])
        self.assertIn("--python-identity", batches[0]["requiresRuntimeArgs"])
        self.assertNotIn("--python-identity", batches[1]["requiresRuntimeArgs"])

    def test_prepare_seed_inputs_requires_both_digests_before_writing(self):
        release = {"referenceRevision": "active"}
        inventory, coverage = {"entries": []}, {"entries": []}
        digest = sync.active.audit.sha256(sync.active.encoded(coverage))
        with patch.object(sync.active, "prepare_inputs", return_value=(inventory, coverage)), \
                patch.object(sync.active, "replay_input_hashes", return_value={"inventory": digest, "coverage": "incorrect"}), \
                patch.object(sync.active, "store_input") as write:
            with self.assertRaisesRegex(ValueError, "Active recording input digests"):
                recording.prepare_recording_inputs(sync.active, release)
            write.assert_not_called()

    def test_upgrade_uses_paired_target_as_the_next_release_seed(self):
        from contextlib import redirect_stdout
        from io import StringIO
        import json

        revision = "b" * 40
        old = {"referenceRevision": "a" * 40, "techniqueReplay": {"reviewedInventory": "review.json"}}
        proof = sync.ROOT / "target/new/comparison.json"
        pin = "c" * 64
        pins = {"inventory": "d" * 64, "coverage": "e" * 64}
        inventory = {"entries": [], "sourceRoot": "original"}
        coverage = {"entries": [{"sourceId": "next", "referenceEndpoint": "/next",
            "referenceKind": "java-direct", "cases": [{"id": "newly-recorded"}]}]}
        plan = {"sourceRoot": "original", "mode": "plan", "base": revision, "target": "f" * 40,
                "selection": {"technique": ["next"], "stateful": [], "manual": []}, "firstSources": ["next"],
                "addedSources": [], "removedSources": [], "unclassifiedSources": [], "workingTreePaths": [],
                "consumerPaths": [], "testChanges": [], "reviewPaths": []}
        argv = ["backend-sync.py", "plan", "--to", "new", "--target-projection", str(proof),
                "--target-projection-sha256", pin, "--write-recording-inputs", "--json"]
        paths = {"inventory": "target/new/inventory.json", "coverage": "target/new/coverage.json"}
        with (patch.object(sys, "argv", argv),
              patch.object(sync.active, "RELEASE", Mock(read_bytes=lambda: json.dumps(old).encode())),
              patch.object(sync.active.audit, "read_workspace_file", return_value=b'{"entries":[]}'),
              patch.object(sync.active, "load_target_projection", return_value=(revision, pins, inventory, coverage)) as load,
              patch.object(sync.catalogue, "check_recorded_reference") as check,
              patch.object(sync, "upstream_plan", return_value=plan) as inspect,
              patch.object(recording, "prepare_recording_inputs") as prepare, redirect_stdout(StringIO()) as stdout):
            self.assertEqual(sync.main(), 0)
        load.assert_called_once_with(proof, pin)
        check.assert_called_once_with(inventory, revision)
        inspect.assert_called_once_with(old, inventory, revision, "new")
        prepare.assert_not_called()
        work = json.loads(stdout.getvalue())["recordingPlan"]
        self.assertEqual(work["seedRevision"], revision)
        self.assertEqual(work["caseCount"], 1)
        self.assertEqual(work["batches"][0]["sources"][0]["caseIds"], ["newly-recorded"])
        self.assertEqual(work["inputFiles"], paths)

    def test_unavailable_seed_and_dirty_reference_are_explicit_and_empty_commit_writes_nothing(self):
        plan = {"sourceRoot": "unused", "target": "new", "testChanges": [], "selection": {"technique": ["needed"],
                "stateful": [], "manual": []}, "firstSources": [], "addedSources": [], "removedSources": [],
                "unclassifiedSources": [], "workingTreePaths": ["astropy/new.py"], "consumerPaths": []}
        missing = recording.recording_work(plan, None, "active")
        self.assertFalse(missing["available"])
        self.assertIsNone(missing["caseCount"])
        self.assertEqual(missing["sourceReview"]["missingSeeds"], ["needed"])
        self.assertEqual(missing["workingTreePaths"], ["astropy/new.py"])
        empty = recording.recording_work({**plan, "selection": {**plan["selection"], "technique": []}}, None, "active")
        self.assertTrue(empty["available"])
        self.assertEqual(empty["caseCount"], 0)
        self.assertEqual(empty["batches"], [])


if __name__ == "__main__":
    unittest.main()
