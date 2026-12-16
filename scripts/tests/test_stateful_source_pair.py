import importlib
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audit"))
pair = importlib.import_module("stateful-source-pair")


class StatefulPairTests(unittest.TestCase):
    def test_complete_figure_sequence_includes_idempotence_and_round_trip_hash(self):
        empty = {"installed": 0, "bytes": 0, "total": 12, "complete": False}
        missing = {"err": "dianji.figure.not_installed"}
        values = [empty, missing, {"err": "dianji.figure.bad"}, {"written": True},
                  {"written": False}, {**empty, "installed": 1, "bytes": 17}, {"png": "abcdef"},
                  {"removed": 1}, {"removed": 0}, empty, missing]
        rows = [{"status": 200, "value": v} for v in values]
        pair.verify_figures(rows, "abcdef", 17)
        with self.assertRaises(ValueError):
            pair.verify_figures(rows, "modified", 17)
        rows[4]["value"] = {"written": True}
        with self.assertRaises(ValueError):
            pair.verify_figures(rows, "abcdef", 17)

    def test_figure_transitions_are_checked_even_if_both_implementations_fail(self):
        with self.assertRaises(ValueError):
            pair.verify_figures([{"status": 200, "value": {"written": False}}] * 10, "aa", 10)

    def test_figure_comparison_rejects_numeric_flags(self):
        with self.assertRaises(ValueError):
            pair.require_value("write", {"written": 1}, {"written": True})

    def test_pattern_clocks_are_validated_before_comparison(self):
        row = {"startMs": 1000, "endMs": 1010}
        value = {"Result": {"Male": {"tm": 1011, "tmStr": "1970-01-01 08:00:01"},
                            "Female": {"tm": 1000, "tmStr": "1970-01-01 08:00:01"}}}
        with self.assertRaises(ValueError):
            pair.pattern_value(row, value, {})

    def test_repeated_pattern_preserves_clock_origin_and_other_fields(self):
        row = {"startMs": 1000, "endMs": 1010}
        value = {"Result": {"Male": {"tm": 1001, "tmStr": "1970-01-01 08:00:01", "name": "x"},
                            "Female": {"tm": 1002, "tmStr": "1970-01-01 08:00:01"}}}
        cache = {}
        first = pair.pattern_value(row, value, cache)
        repeat = pair.pattern_value({"startMs": 3000, "endMs": 3010}, value, cache)
        self.assertEqual(first, repeat)
        self.assertEqual(first["Result"]["Male"]["name"], "x")
        self.assertIn("tm", value["Result"]["Male"])

    def test_comparison_catches_pattern_recreation_on_repeat(self):
        def sample(first, repeat):
            rows = []
            for index, ms in enumerate((first, repeat)):
                person = {"tm": ms, "tmStr": "1970-01-01 08:00:01"}
                rows.append({"caseId": str(index), "startMs": first + index * 30,
                             "endMs": first + index * 30 + 1, "params": {}, "status": 200,
                             "decodedText": json.dumps({"Result": {"Male": person, "Female": person}})})
            return {"runtime": [], "figures": [], "clock": [], "anonymousPattern": rows, "calculations": []}

        self.assertEqual(pair.compare(sample(1000, 1000), sample(1200, 1200)), [])
        issues = pair.compare(sample(1000, 1000), sample(1200, 1230))
        self.assertEqual([(r["group"], r["index"]) for r in issues], [("anonymousPattern", 1)])

    def test_calculation_checks_whole_body_and_timestamp_provenance(self):
        def sample(name, tm):
            person = {"tm": tm, "tmStr": "1970-01-01 08:00:01"}
            body = {"Result": {"Male": person, "Female": person}}
            return {"calculations": [
                {"caseId": "pattern/birth-initializes", "startMs": 1000, "endMs": 1010, "params": {},
                 "status": 200, "decodedText": json.dumps({"Result": {"bazi": {"name": name}}})},
                {"caseId": "pattern/birth-first-read", "startMs": 1200, "endMs": 1210, "params": {},
                 "status": 200, "decodedText": json.dumps(body)},
                {"caseId": "pattern/birth-repeat", "startMs": 1300, "endMs": 1310, "params": {},
                 "status": 200, "decodedText": json.dumps(body)},
            ]}
        groups = ["calculations"]
        self.assertEqual(pair.compare(sample("a", 1000), sample("a", 1001), groups), [])
        self.assertTrue(pair.compare(sample("a", 1000), sample("b", 1000), groups))
        self.assertTrue(pair.compare(sample("a", 1000), sample("a", 1200), groups))
