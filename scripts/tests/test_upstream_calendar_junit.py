"""Regression checks for the original calendar JUnit replay and its reviewable fixtures."""
from decimal import Decimal
import gzip
import importlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

AUDIT = Path(__file__).resolve().parents[1] / "audit"
with patch.object(sys, "path", [str(AUDIT), *sys.path]):
    replay = importlib.import_module("replay-upstream-calendar-junit")


class UpstreamCalendarJUnitTests(unittest.TestCase):
    def test_selects_every_direct_model_suite_in_release_order(self):
        dates = replay.TEST_PATH
        zone = dates.replace("OnlyFourColumnsBcYearTest", "ZiWeiChartDirectTimeNongliTest")
        nested = zone.replace("model/", "model/sub/")
        files = [zone, dates, nested, dates.replace("Test.java", "Helper.java")]
        self.assertEqual(replay.select_model_tests(files, None, all_models=True), [dates, zone])
        self.assertEqual(replay.select_model_tests(files, None, all_models=False), [dates])
        self.assertEqual(replay.select_model_tests(files, ["ZiWeiChartDirectTimeNongliTest"], all_models=False), [zone])
        for selected in (["UnknownTest"], ["OnlyFourColumnsBcYearTest"] * 2, ["../EscapeTest"]):
            with self.subTest(selected=selected), self.assertRaises(ValueError):
                replay.select_model_tests(files, selected, all_models=False)
        with self.assertRaises(ValueError):
            replay.select_model_tests([], None, all_models=True)

    def test_solar_offset_import_requires_reviewed_junit_source_and_unique_inputs(self):
        with patch.object(sys, "path", [str(AUDIT), *sys.path]):
            source = importlib.import_module("import-reference-test-cases")
        with self.assertRaisesRegex(ValueError, "solar offset.*changed"):
            source.bazi_solar_offset_cases("class ChangedTest {}")
        with patch.object(source, "SOLAR_TEST_SHA256", source.sha256(b"verified")):
            rows = source.bazi_solar_offset_cases("verified")
        self.assertEqual(len(rows), 18)
        self.assertEqual(len({row["requestText"] for row in rows}), len(rows))
        self.assertEqual({row["endpoint"] for row in rows}, {"/bazi/direct"})
        india = next(r for r in rows if r["id"].endswith("/india"))
        self.assertEqual(json.loads(india["requestText"])["zone"], "+05:30")
        self.assertEqual(india["upstreamCase"]["offsetSeconds"], [0, 0])

    def test_invalid_solar_capture_never_replaces_previous_valid_cache(self):
        with patch.object(sys, "path", [str(AUDIT), *sys.path]):
            workflow = importlib.import_module("replay-bazi-solar-offset")
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            previous, plan, release = root / "source.json.gz", root / "plan.json", root / "release.json"
            previous.write_bytes(b"previous good reference")
            plan.write_bytes(b"{}")
            release.write_text('{"referenceRevision":"test"}', encoding="utf8")
            def record(command, **_):
                output = Path(command[command.index("--output") + 1])
                output.write_bytes(b"unverified source")
            cli = ["solar", "--candidate", "test.exe", "--candidate-sha256", "candidate-sha",
                   "--refresh-record-plan", str(plan), "--runtime-project", str(root)]
            with (patch.object(workflow, "ROOT", root), patch.object(workflow, "EVIDENCE", root),
                  patch.object(workflow, "CACHE", previous), patch.object(workflow.active, "RELEASE", release),
                  patch.object(workflow.upstream, "validated_solar_plan"), patch.object(workflow.subprocess, "run", side_effect=record),
                  patch.object(workflow, "replay", return_value=False), patch.object(sys, "argv", cli)):
                self.assertEqual(workflow.main(), 1)
            self.assertEqual(previous.read_bytes(), b"previous good reference")
            self.assertEqual(list((root / "target/tmp").iterdir()), [])

    def test_native_result_preserves_the_wire_decimal(self):
        expected = b'{"escaped":"Result: \\"","instant":2440000.1234500000000123,"other":[true,1]}'
        raw = b'{ "leading": {"Result":null}, "Result" : ' + expected + b', "code":0 }'
        self.assertEqual(replay.result_bytes(raw), expected)
        self.assertEqual(json.loads(expected, parse_float=Decimal)["instant"], Decimal("2440000.1234500000000123"))
        with self.assertRaises(ValueError):
            replay.result_bytes(b'{"missing":0}')

    def test_update_uses_existing_requests_but_requires_a_new_source_revision_on_normal_replay(self):
        fixture = json.loads(gzip.decompress(replay.FIXTURE.read_bytes()))
        with self.assertRaisesRegex(ValueError, "revision"):
            replay.fixture_cases(fixture["sourceRevision"] + "-next")
        self.assertEqual(replay.fixture_cases(fixture["sourceRevision"]),
                         replay.fixture_cases(fixture["sourceRevision"] + "-next", proposing=True))

    def test_horizon_case_is_selected_by_upstream_class_and_bound_to_birth_route(self):
        fixture = json.loads(gzip.decompress(replay.HORIZON_FIXTURE.read_bytes()))
        cases = replay.fixture_cases(fixture["sourceRevision"], fixture_path=replay.HORIZON_FIXTURE)
        self.assertEqual({route for route, request in cases}, {"/jieqi/birth"})
        self.assertEqual(len(cases), 1)
        self.assertEqual(replay.fixtures_for_tests([replay.HORIZON_TEST_PATH]), [replay.HORIZON_FIXTURE])
        self.assertEqual(replay.fixtures_for_tests(["anotherTest.java"]), [])
        self.assertEqual(set(replay.fixtures_for_tests([replay.TEST_PATH, replay.HORIZON_TEST_PATH])),
                         {replay.FIXTURE, replay.HORIZON_FIXTURE})

    def test_proposal_preserves_request_order_and_binds_upstream_evidence(self):
        baseline = dict(rows=[{"sourceSha256": "abc"}], tested=2, errors=[], exit=0)
        actual = {"a": {"request": {"year": 1}}, "b": {"request": {"year": 2}}}
        proposal = replay.proposed_fixture("commit", "source", baseline, dict.fromkeys(["b", "a"]), actual)
        self.assertEqual(proposal["cases"], [actual["b"], actual["a"]])
        self.assertEqual(proposal["sourceRevision"], "commit")
        self.assertEqual(proposal["originalTestSha256"], "source")
        self.assertEqual(proposal["referenceRecordingSha256"], replay.digest(replay.active.encoded(baseline["rows"])))

    def test_no_partial_or_failed_original_capture_can_be_promoted(self):
        good = dict(rows=[{}], tested=2, errors=[], exit=0)
        for overrides in ({"rows": []}, {"errors": ["failed"]}, {"tested": 0}, {"exit": 1}):
            with self.subTest(overrides), self.assertRaises(ValueError):
                replay.proposed_fixture("commit", "source", good | overrides, {"a": None}, {"a": {}})
        with self.assertRaises(ValueError):
            replay.proposed_fixture("commit", "source", good, {"a": None, "b": None}, {"a": {}})
        with self.assertRaises(ValueError):
            replay.proposed_fixture("commit", "source", good, {}, {})


if __name__ == "__main__":
    unittest.main()
