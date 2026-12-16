"""Checks for the service suite's two-witness reference delta."""
import importlib
import json
import sys
import tempfile
import unittest
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audit"))
delta = importlib.import_module("reference-service-delta")


class ServiceDeltaTests(unittest.TestCase):
    def test_http_status_change_requires_identical_original_statuses(self):
        self.assertEqual(delta.status_change(500, 200, 200), {"oldStatus": 500, "httpStatus": 200})
        self.assertEqual(delta.status_change(200, 200, 200), {})
        for statuses in ((500, 200, 500), (200, None, None), (200, 0, 0)):
            with self.assertRaises(ValueError):
                delta.status_change(*statuses)

    def test_request_identity_requires_language_route_hash_and_disambiguation(self):
        index = {("python-direct", "/india/chart", "abc"): {"normal": 0, "repeat": 1}}
        self.assertEqual(delta.find_index(index, "python-direct", "/india/chart", "abc", "repeat"), 1)
        for kind, path, sha, name in (("java-direct", "/india/chart", "abc", "normal"),
                                      ("python-direct", "/other", "abc", "normal"),
                                      ("python-direct", "/india/chart", "xxx", "normal"),
                                      ("python-direct", "/india/chart", "abc", "absent")):
            with self.assertRaises(ValueError):
                delta.find_index(index, kind, path, sha, name)

    def test_both_witnesses_must_match_even_when_json_types_or_array_order_differ(self):
        for left, right in (('{"a":1}', '{"a":true}'), ('[1,2]', '[2,1]'),
                            ('{"a":1.00000000000000001}', '{"a":1}')):
            with self.assertRaises(ValueError):
                delta.changes("mancy", "python-direct", "/taiyi/pan", "{}", left, right)
        with self.assertRaises(ValueError):
            delta.changes("india", "python-direct", "/india/rectify", "{}", '{"elapsedMs":1}', '{"elapsedMs":-2}')

    def test_existing_metric_validation_preserved_and_only_changed_fields_are_emitted(self):
        before = '{"elapsedMs":2,"stable":9,"items":[1,2],"removed":"x"}'
        one = '{"elapsedMs":1,"stable":9,"items":[1,3],"added":1.00000000000000001}'
        two = one.replace('"elapsedMs":1', '"elapsedMs":0')
        patch = delta.changes("india", "python-direct", "/india/rectify", before, one, two)
        self.assertEqual(json.loads(delta.encode(patch), parse_float=Decimal),
                         [["remove", ["Result","removed"]], ["add", ["Result","added"], Decimal("1.00000000000000001")],
                          ["set", ["Result","items",1], 3]])
        # If a metric first appears in the new release, retain its real value.
        introduced = delta.changes("india", "python-direct", "/india/rectify", "{}",
                                   '{"elapsedMs":12}', '{"elapsedMs":17}')
        self.assertEqual(introduced, [["add", ["Result", "elapsedMs"], 12]])

    def test_capture_without_both_completion_reports_cannot_publish(self):
        with tempfile.TemporaryDirectory() as temp:
            with self.assertRaises((ValueError, FileNotFoundError)):
                delta.witnesses(Path(temp), 7892)


if __name__ == "__main__":
    unittest.main()
