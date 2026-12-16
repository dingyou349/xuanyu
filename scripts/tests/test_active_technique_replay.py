"""Active backend replay binds release source anchors, scope and complete HTTP recordings."""

import copy
import gzip
import hashlib
import importlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audit"))
active = importlib.import_module("replay-active-techniques")
audit = importlib.import_module("reference-technique-coverage")
inventory_tool = importlib.import_module("reference-backend-inventory")


def encode(value):
    return (json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")) + "\n").encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


class ActiveTechniqueTests(unittest.TestCase):
    def test_owned_listener_retries_a_timeout_but_not_an_identity_failure(self):
        timed_out = subprocess.TimeoutExpired(["powershell"], 60)
        with patch.object(active.server.subprocess, "check_output", side_effect=[timed_out, b"4231"]) as probe:
            self.assertEqual(active.server.owned_listener(723), 4231)
            self.assertEqual(probe.call_count, 2)
        with patch.object(active.server.subprocess, "check_output",
                          side_effect=subprocess.CalledProcessError(1, "identity")) as probe:
            with self.assertRaises(subprocess.CalledProcessError):
                active.server.owned_listener(723)
            self.assertEqual(probe.call_count, 1)

    def test_source_revision_is_bound_to_the_designated_checkout_and_its_project(self):
        with tempfile.TemporaryDirectory() as tmp:
            checkout = Path(tmp) / "upstream"
            project = checkout / "local/workspace/project"
            project.mkdir(parents=True)
            def git(*args):
                return subprocess.check_output(["git", "-C", str(checkout), "-c", "user.name=Test",
                                                "-c", "user.email=test@example.invalid", *args]).decode().strip()
            git("init", "--quiet")
            for tree in ["astropy", "astrostudysrv", "astrostudyui"]:
                (project / tree).mkdir()
                (project / tree / "source").write_text("original", encoding="utf-8")
            git("add", ".")
            git("commit", "--quiet", "-m", "reference release")
            revision = git("rev-parse", "HEAD")
            pointer = checkout / "HOROSA_PROJECT_DIR.txt"
            pointer.write_text("# current project\nlocal/workspace/project\n", encoding="utf-8-sig")
            (checkout / "README.md").write_text("updated documentation", encoding="utf-8")
            git("add", "README.md")
            git("commit", "--quiet", "-m", "docs only")
            check = inventory_tool.check_reference_revision
            self.assertEqual(check(project, revision, checkout)["checkoutHead"], git("rev-parse", "HEAD"))
            other = Path(tmp) / "other"
            other.mkdir()
            with self.assertRaises(ValueError):
                check(other, revision, checkout)
            pointer.write_text(str(other), encoding="utf-8")
            with self.assertRaises(ValueError):
                check(other, revision, checkout)
            pointer.unlink()
            self.assertEqual(check(project, revision, checkout)["sourceRoot"], str(project.resolve()))
            (project / "astropy/source").write_text("changed algorithm", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "astropy"):
                check(project, revision, checkout)

    def test_recorded_reference_checks_the_pinned_git_sources_after_checkout_upgrade(self):
        with tempfile.TemporaryDirectory() as tmp:
            checkout = Path(tmp) / "upstream"
            project = checkout / "local/workspace/project"
            for name in inventory_tool.PROJECT_TREES:
                directory = project / name
                directory.mkdir(parents=True)
                (directory / "source").write_bytes(b"reference edition\n")

            def git(*args):
                return subprocess.check_output(["git", "-C", str(checkout), "-c", "core.autocrlf=false",
                                                "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                                                *args]).decode().strip()

            git("init", "--quiet")
            git("add", ".")
            git("commit", "--quiet", "-m", "recorded")
            revision = git("rev-parse", "HEAD")
            (project / "astropy/source").write_bytes(b"new edition\n")
            git("commit", "--quiet", "-am", "upgrade")
            source = {"path": "astropy/source", "sha256": digest(b"reference edition\r\n")}
            inventory = {"sourceRoot": str(project), "entries": [{"source": source}]}

            checked = inventory_tool.check_recorded_reference(inventory, revision, checkout)
            self.assertEqual(checked["referenceRevision"], revision)
            self.assertEqual(checked["checkoutHead"], git("rev-parse", "HEAD"))
            with self.assertRaisesRegex(ValueError, "Reference files differ"):
                inventory_tool.check_reference_revision(project, revision, checkout)

            source["sha256"] = digest(b"new edition\n")
            with self.assertRaisesRegex(ValueError, "astropy/source"):
                inventory_tool.check_recorded_reference(inventory, revision, checkout)

    def test_release_launcher_uses_default_workers_even_after_a_diagnostic_run(self):
        key = "XUANYU_REFERENCE_PYTHON_WORKERS"
        with patch.object(active.os, "environ", {key: "1"}), patch.object(
            active.server.subprocess, "Popen", side_effect=OSError("captured launch")
        ) as launch:
            with self.assertRaisesRegex(OSError, "captured launch"):
                with active.server.isolated_candidate(None, Path("candidate"), "unused", Path("state")):
                    self.fail("the launcher should have been intercepted")
            self.assertFalse(key in launch.call_args.kwargs["env"], "single-worker override leaked into release replay")
            self.assertEqual(active.os.environ[key], "1")

    def setUp(self):
        self.files = {}
        rows = [dict(id=key, language="java", symbol="Controller." + key, paths=["/" + key],
                     mapping=key, source={"path": "Controller.java", "line": index, "sha256": "1" * 64},
                     implementation={"status": "identified" if key == "old" else "out-of-scope"})
                for index, key in enumerate(["old", "extra", "state", "other"], 1)]
        self.inventory = {"schemaVersion": 1, "sourceRoot": "C:/reference/project", "entries": rows}
        self.review = copy.deepcopy(self.inventory)
        self.review["entries"][0]["source"].update(line=99, sha256="9" * 64)
        self.review["entries"][1]["implementation"]["status"] = "verified"
        self.review["entries"][2]["implementation"] = {"status": "identified", "replayMode": "stateful-http"}
        self.files["review.json"] = encode(self.review)
        self.coverage = {"schemaVersion": 1, "inventoryAnchorSha256": audit.inventory_anchor_sha256(self.inventory),
                         "entries": [{"sourceId": "old", "cases": [{"id": "base-case"}]}]}
        self.raw = {"meta": {"referenceRevision": "a" * 40, "source": "java-direct"},
                    "cases": [{"endpoint": "/extra", "id": "default"}, {"endpoint": "/unrelated", "id": "skip"},
                              {"endpoint": "/extra", "id": "edge"}]}
        self.route = {"sourceId": "extra", "referenceKind": "java-direct", "referenceEndpoint": "/extra",
                      "candidate": {"adapter": "native-endpoint", "endpoint": "reference/java/extra"},
                      "caseCount": 2, "defaultScenario": "default", "scenarioOverrides": {"edge": ["boundary"]},
                      "requiredScenarios": ["default", "boundary"], "scenarioNotes": {"boundary": "edge"}}
        review_scope = {"old": {"status": "identified"}, "extra": {"status": "identified"},
                        "state": {"status": "identified", "replayMode": "stateful-http"},
                        "other": {"status": "out-of-scope"}}
        coverage = self.pin("coverage.json", self.coverage)
        self.recipe = {"inventory": self.pin("inventory.json", self.inventory), "reviewedInventory": "review.json",
                       "scopeSha256": digest(encode(review_scope)), "additionalRoutes": [self.route],
                       "recordings": [self.pin("raw.json.gz", self.raw)]}
        self.release = {"version": 1, "referenceRevision": "a" * 40, "coverage": coverage["path"],
                        "coverageSha256": coverage["sha256"], "techniqueReplay": self.recipe}

    def pin(self, path, obj):
        data = encode(obj)
        self.files[path] = gzip.compress(data, mtime=0) if path.endswith(".gz") else data
        return {"path": path, "sha256": digest(self.files[path])}

    def prepare(self):
        return active.prepare_inputs(self.release, self.files.__getitem__)

    def test_combines_release_anchors_with_reviewed_scope_and_original_indices(self):
        inventory, coverage = self.prepare()
        self.assertEqual(audit.inventory_anchor_sha256(inventory), self.coverage["inventoryAnchorSha256"])
        self.assertEqual([entry["sourceId"] for entry in coverage["entries"]], ["old", "extra"])
        extra = coverage["entries"][1]["cases"]
        self.assertEqual([(c["id"], c["recording"]["index"], c["scenarios"]) for c in extra],
                         [("default", 0, ["default"]), ("edge", 2, ["boundary"])])
        self.assertEqual(extra[1]["recording"]["sha256"], self.recipe["recordings"][0]["sha256"])
        self.assertEqual(extra[1]["comparison"], {"mode": "full-json", "referencePointer": "",
                         "candidatePointer": "", "numericPolicy": "exact", "arrayOrder": "preserve",
                         "excludedPointers": []})

    def test_frozen_inputs_recover_missing_local_indexes_and_keep_original_pins(self):
        expected = self.prepare()
        values = dict(zip(("inventory", "coverage"), expected, strict=True))
        self.recipe["frozenInputs"] = {kind: f"frozen-{kind}.json.gz" for kind in values}
        self.recipe["effectiveInputSha256"] = {kind: digest(encode(value)) for kind, value in values.items()}
        for kind, value in values.items():
            self.pin(self.recipe["frozenInputs"][kind], value)

        def read(path):
            if path not in self.files:
                raise FileNotFoundError(path)
            return self.files[path]

        del self.files["inventory.json"]
        self.assertEqual(active.prepare_inputs(self.release, read), expected)
        self.files["coverage.json"] += b"changed"
        with self.assertRaisesRegex(ValueError, "Release input digest differs"):
            active.prepare_inputs(self.release, read)
        del self.files["review.json"]
        self.assertEqual(active.prepare_inputs(self.release, read, recorded=True), expected)
        self.pin("frozen-coverage.json.gz", {"entries": []})
        with self.assertRaisesRegex(ValueError, "Frozen release coverage digest differs"):
            active.prepare_inputs(self.release, read, recorded=True)

    def test_target_projection_requires_complete_unmodified_original_witnesses(self):
        inventory, coverage = self.prepare()
        pins = {kind: digest(encode(value)) for kind, value in (("inventory", inventory), ("coverage", coverage))}
        revision = "b" * 40
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            target = root / "target/reviewed"
            target.mkdir(parents=True)
            for kind, value in (("inventory", inventory), ("coverage", coverage)):
                (target / (kind + ".json")).write_bytes(encode(value))
            report = target / "comparison.json"
            complete = {"schemaVersion": 1, "referenceRevision": revision, "sourceReportSha256": ["1" * 64, "2" * 64],
                        "published": True, "provisional": False, "releasePassed": 3, "total": 3,
                        **{kind + "Sha256": value for kind, value in pins.items()}}
            with patch.object(active, "ROOT", root):
                raw = encode(complete)
                report.write_bytes(raw)
                self.assertEqual(active.load_target_projection(report, digest(raw)), (revision, pins, inventory, coverage))
                for invalid in ({"provisional": True}, {"releasePassed": 2}, {"sourceReportSha256": ["2" * 64] * 2}):
                    raw = encode({**complete, **invalid})
                    report.write_bytes(raw)
                    with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                        active.load_target_projection(report, digest(raw))
                with self.assertRaisesRegex(ValueError, "digest"):
                    active.load_target_projection(report, "a" * 64)

    def test_reviewed_error_can_require_all_fields_including_a_timing_field_on_success(self):
        success = {**active.FULL_RESPONSE, "candidatePointer": "/Result", "excludedPointers": ["/meta/timingMs/total"]}
        error = {**success, "excludedPointers": []}
        self.route.update(comparison=success, comparisonOverrides={"edge": error})
        _, coverage = self.prepare()
        self.assertEqual([c["comparison"] for c in coverage["entries"][1]["cases"]], [success, error])
        self.route["comparisonOverrides"]["stale-id"] = error
        with self.assertRaisesRegex(ValueError, "reviewed"):
            self.prepare()

    def test_detects_changed_reviewed_scope_even_if_source_ids_stay_identical(self):
        self.review["entries"][-1]["implementation"]["status"] = "pending"
        self.files["review.json"] = encode(self.review)
        with self.assertRaisesRegex(ValueError, "scope"):
            self.prepare()

    def test_release_inventory_cannot_substitute_another_source_tree(self):
        self.inventory["sourceRoot"] = "C:/other/project"
        self.recipe["inventory"] = self.pin("inventory.json", self.inventory)
        with self.assertRaisesRegex(ValueError, "source root"):
            self.prepare()

    def test_only_the_complete_formal_order_uses_its_reviewed_replacements(self):
        baseline, coverage = self.prepare()
        original = coverage["entries"][1]["cases"][0]
        new_record = {**original["recording"], "path": "formal.json.gz", "sha256": "6" * 64}
        proposal = {"baseCoverageSha256": digest(encode(coverage)), "expectedCases": 3,
                    "sourceReports": ["2" * 64, "3" * 64],
                    "replacements": [{"sourceId": "extra", "caseId": original["id"], "fullIndex": 1,
                                      "requestSha256": "4" * 64, "previousRecording": original["recording"],
                                      "comparisonSha256": digest(encode(original["comparison"]).rstrip(b"\n")),
                                      "recording": new_record}]}
        recipe = self.pin("formal-order.json", proposal)
        modified = copy.deepcopy(coverage)
        modified["entries"][1]["cases"][0].update(recording=new_record, formalRequestSha256="4" * 64)
        self.release["techniqueReplay"]["formalOrder"] = {**recipe, "coverageSha256": digest(encode(modified))}
        self.release["techniqueReplay"]["effectiveInputSha256"] = {"coverage": digest(encode(coverage)), "inventory": "a"*64}
        self.assertEqual(self.prepare(), (baseline, coverage))
        self.assertEqual(active.prepare_inputs(self.release, self.files.__getitem__, formal_order=True), (baseline, modified))
        self.assertEqual(active.replay_input_hashes(self.release)["coverage"], digest(encode(coverage)))
        self.assertEqual(active.replay_input_hashes(self.release, formal_order=True)["coverage"], digest(encode(modified)))
        self.files["formal-order.json"] += b"changed"
        with self.assertRaisesRegex(ValueError, "digest"):
            active.prepare_inputs(self.release, self.files.__getitem__, formal_order=True)

    def test_rejects_changed_http_anchor_and_duplicate_review_identity(self):
        for mutation in ("anchor", "duplicate"):
            with self.subTest(mutation=mutation):
                reviewed = copy.deepcopy(self.review)
                if mutation == "anchor":
                    reviewed["entries"][1]["paths"] = ["/changed"]
                else:
                    reviewed["entries"].append(reviewed["entries"][1])
                self.files["review.json"] = encode(reviewed)
                with self.assertRaises(ValueError):
                    self.prepare()

    def test_detects_missing_or_duplicate_source_coverage(self):
        for ids in ([], [self.route, self.route]):
            with self.subTest(count=len(ids)):
                self.recipe["additionalRoutes"] = ids
                with self.assertRaises(ValueError):
                    self.prepare()

    def test_rejects_modified_pins_cross_revision_and_truncated_recordings(self):
        self.files["raw.json.gz"] += b"drift"
        with self.assertRaisesRegex(ValueError, "digest"):
            self.prepare()
        for mutation in ("revision", "truncated", "duplicate", "stale scenario"):
            with self.subTest(mutation=mutation):
                capture = copy.deepcopy(self.raw)
                if mutation == "revision":
                    capture["meta"]["referenceRevision"] = "b" * 40
                elif mutation == "truncated":
                    capture["cases"].pop()
                elif mutation == "duplicate":
                    capture["cases"][-1]["id"] = "default"
                else:
                    self.route["scenarioOverrides"]["absent"] = ["invalid"]
                self.recipe["recordings"] = [self.pin("raw.json.gz", capture)]
                with self.assertRaises(ValueError):
                    self.prepare()

    def test_selection_rejects_skipped_unknown_or_repeated_sources(self):
        _, coverage = self.prepare()
        for selection in (["other"], ["state"], ["extra", "extra"], []):
            with self.subTest(selection=selection), self.assertRaises(ValueError):
                active.select_sources(coverage, selection)
        self.assertIsNone(active.select_sources(coverage, None))
        self.assertEqual(active.select_sources(coverage, ["extra"]), ["extra"])

    def test_reuses_evidence_inputs_by_content_and_detects_existing_damage(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            target, hash_value = active.store_input(directory, "coverage", self.coverage)
            before = target.stat().st_mtime_ns
            self.assertEqual(active.store_input(directory, "coverage", self.coverage), (target, hash_value))
            self.assertEqual(target.stat().st_mtime_ns, before)
            self.assertEqual(list(directory.iterdir()), [target])
            target.write_bytes(b"damaged")
            with self.assertRaisesRegex(ValueError, "digest"):
                active.store_input(directory, "coverage", self.coverage)


if __name__ == "__main__":
    unittest.main()
