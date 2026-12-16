from base64 import b64encode
import hashlib
import importlib
from pathlib import Path
import sys
import unittest
from copy import deepcopy
import gzip
import io

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audit"))
sequence = importlib.import_module("replay-technique-sequences")


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


class TechniqueSequenceTests(unittest.TestCase):
    def setUp(self):
        self.case = {"sourceId": "python:Chart.index", "caseId": "clock-edge",
                     "endpoint": "/", "requestText": '{"hour":0}', "requestSha256": digest('{"hour":0}'),
                     "httpStatus": 200, "decodedText": '{"planets":[9007199254740993,true]}',
                     "decodedSha256": digest('{"planets":[9007199254740993,true]}')}
        self.rule = {"mode": "full-json", "referencePointer": "", "candidatePointer": "/Result",
                     "excludedPointers": [], "arrayOrder": "preserve", "numericPolicy": "exact"}
        self.route = {"adapter": "native-endpoint", "endpoint": "reference/python/chart"}

    def test_matches_the_final_native_envelope_and_preserves_original_request_bytes(self):
        def send(endpoint, body):
            self.assertEqual(endpoint, "/api/v1/predict/native")
            self.assertEqual(body, b'{"endpoint":"reference/python/chart","params":{"hour":0}}')
            return 200, b'{"Result":{"planets":[9007199254740993,true]},"ResultCode":0}'
        got = sequence.compare_case(self.case, self.route, self.rule, send)
        self.assertEqual(got["status"], "passed")
        self.assertEqual(got["differenceCount"], 0)
        self.assertEqual(got["requestSha256"], self.case["requestSha256"])

    def test_status_missing_fields_array_order_and_one_unit_of_precision_remain_observable(self):
        for status, result in ((500, '{"Result":{"planets":[9007199254740993,true]}}'),
                               (200, '{"Result":{"planets":[9007199254740992,true]}}'),
                               (200, '{"Result":{"planets":[true,9007199254740993]}}'),
                               (200, '{"Result":{"planets":[9007199254740993,1]}}'),
                               (200, '{"other":{}}')):
            with self.subTest(result=result, http=status):
                row = sequence.compare_case(self.case, self.route, self.rule,
                                            lambda *_: (status, result.encode()))
                self.assertEqual(row["status"], "failed")
                self.assertGreater(row["differenceCount"], 0)

    def test_invalid_capture_or_weakened_rule_is_rejected_before_sending(self):
        send = lambda *_: self.fail("invalid source must never reach the candidate")
        for case in ({**self.case, "requestText": '{"hour":3}'},
                     {**self.case, "decodedSha256": "0" * 64},
                     {**self.case, "httpStatus": True}):
            with self.subTest(case=case), self.assertRaises(ValueError):
                sequence.compare_case(case, self.route, self.rule, send)
        for rule in ({**self.rule, "numericPolicy": "approx"}, {**self.rule, "excludedPointers": ["/planets"]}):
            with self.subTest(rule=rule), self.assertRaises(ValueError):
                sequence.compare_case(self.case, self.route, rule, send)

    def test_order_digest_binds_input_and_source_but_not_candidate(self):
        other = {**self.case, "caseId": "another"}
        forward = sequence.order_digest([self.case, other])
        self.assertNotEqual(forward, sequence.order_digest([other, self.case]))
        self.assertNotEqual(forward, sequence.order_digest([self.case, {**other, "requestSha256": "0" * 64}]))
        self.assertNotEqual(forward, sequence.order_digest([self.case, {**other, "sourceId": "java:Chart.chart"}]))

    def test_independent_receipts_must_be_complete_and_use_distinct_actual_processes(self):
        src = {"referenceRevision": "f" * 40, "pythonPackageSha256": "b" * 64, "javaPackageProofSha256": "c" * 64}
        snap = {"checkout": {"referenceRevision": src["referenceRevision"], "sourceRoot": "C:/source"},
                "pythonPackageSha256": src["pythonPackageSha256"], "javaPackageProofSha256": src["javaPackageProofSha256"]}
        def report(repeat):
            def process(n):
                return {"pid": n, "port": n + 19000, "startTicks": str(n + 100), "executablePath": "C:/original.exe",
                        "sha256": "a" * 64, "listeners": [{"address": "127.0.0.1", "port": n + 19000, "pid": n}]}
            identities = {"java": process(2 * repeat), "python": process(2 * repeat + 1)}
            return {**src, "schemaVersion": 1, "sequence": "test", "repetition": repeat, "total": 1, "complete": True,
                    "retainedResponses": 1, "faults": 0, "checkout": snap["checkout"],
                    "identityBefore": identities, "identityAfter": identities, "snapshotBefore": snap, "snapshotAfter": snap}
        one, two = report(1), report(2)
        sequence.verify_source_pair([one, two], "test", 1, src)
        for bad in ({**two, "complete": False}, {**two, "identityAfter": one["identityBefore"]},
                    {**two, "snapshotAfter": {}}, {**two, "pythonPackageSha256": "9" * 64},
                    {**two, "identityAfter": one["identityBefore"], "identityBefore": one["identityBefore"]}):
            with self.subTest(witness=bad), self.assertRaises(ValueError):
                sequence.verify_source_pair([one, bad], "test", 1, src)

    def test_a_source_response_must_match_the_fixture_at_its_original_sequence_position(self):
        original = {**self.case, "index": 0, "fullIndex": 8, "kind": "python-direct", "rawBodySha256": self.case["decodedSha256"],
                     "rawBodyBase64": b64encode(self.case["decodedText"].encode()).decode(),
                    "encrypted": False, "responseHeaders": {}}
        sequence.check_source_row(self.case, original, 0, 8, "python-direct", "/")
        for bad in ({**original, "index": 1}, {**original, "fullIndex": 99}, {**original, "endpoint": "/other"},
                    {**original, "requestText": "{}"}, {**original, "httpStatus": 400}, {**original, "rawBodyBase64": ""}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                sequence.check_source_row(self.case, bad, 0, 8, "python-direct", "/")

    def test_formal_order_refresh_requires_two_independent_complete_original_runs(self):
        module = importlib.import_module("refresh-formal-technique-baseline")
        release = {"referenceRevision": "f" * 40, "techniqueReplay": {"effectiveInputSha256": {"coverage": "2" * 64}}}
        snap = {"checkout": {"referenceRevision": "f" * 40}, "pythonPackageSha256": "3" * 64,
                "javaPackageProofSha256": "4" * 64}
        def proc(pid):
            return {"pid": pid, "port": 19000 + pid, "startTicks": str(pid), "executablePath": "C:/original.exe",
                    "sha256": "a" * 64, "listeners": [{"address": "127.0.0.1", "pid": pid, "port": 19000 + pid}]}
        def report(i):
            ids = {"java": proc(10+i), "python": proc(i)}
            return {"schemaVersion": 1, "sequence": "full", "repetition": i, "total": 3, "complete": True,
                    "faults": 0, "coverageSha256": "2"*64, "referenceRevision": "f"*40, "snapshotBefore": snap,
                    "pythonPackageSha256": snap["pythonPackageSha256"], "javaPackageProofSha256": snap["javaPackageProofSha256"],
                    "snapshotAfter": snap, "identityBefore": ids, "identityAfter": ids, "observationsSha256": "5"*64}
        pair = [report(1), report(2)]
        module.verify_original_runs(pair, release, 3)
        for bad in [{"total": 2}, {"complete": False}, {"snapshotAfter": {}}, {"coverageSha256": "6"*64},
                    {"identityBefore": pair[0]["identityBefore"], "identityAfter": pair[0]["identityBefore"]}]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                module.verify_original_runs([pair[0], {**pair[1], **bad}], release, 3)

    def test_stale_source_replacement_requires_same_exact_input_order_and_comparison(self):
        module = importlib.import_module("refresh-formal-technique-baseline")
        original = {"path": "old.gz", "sha256": "1"*64, "index": 1, "id": "original-id"}
        coverage = {"entries": [{"sourceId": "up", "cases": [{"id": "one", "recording": original, "comparison": self.rule},
                                                               {"id": "two", "recording": dict(original, index=2), "comparison": self.rule}]}]}
        replacement = {"sourceId": "up", "caseId": "one", "fullIndex": 0, "previousRecording": original,
                       "comparisonSha256": sequence.digest(json_dumps(self.rule)), "requestSha256": "4"*64,
                       "recording": {"path": "new.gz", "sha256":"2"*64,"index":0,"id":"new-source-id"}}
        recipe = {"baseCoverageSha256": sequence.digest(sequence.active.encoded(coverage)), "expectedCases": 2,
                  "sourceReports": ["5"*64,"6"*64], "replacements": [replacement]}
        target = deepcopy(coverage)
        module.apply_reviewed_replacements(target, recipe)
        self.assertEqual(target["entries"][0]["cases"][0]["recording"], replacement["recording"])
        self.assertEqual(target["entries"][0]["cases"][1], coverage["entries"][0]["cases"][1])
        for change in ({"fullIndex":1}, {"caseId":"absent"}, {"previousRecording":dict(original,index=5)},
                       {"comparisonSha256":"0"*64}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                module.apply_reviewed_replacements(deepcopy(coverage),{**recipe,"replacements":[{**replacement,**change}]})

    def test_refreshed_recording_remains_streamable_in_its_source_order(self):
        module = importlib.import_module("refresh-formal-technique-baseline")
        original = [{"id": "late"}, {"id": "early"}]
        raw = module.pack_recording({"source": "java-direct"}, original)
        with gzip.open(io.BytesIO(raw), "rt", encoding="utf8") as stream:
            reader = sequence.history.Recording(stream)
            self.assertEqual(reader.header(), {"source": "java-direct"})
            self.assertEqual(reader.at(1), original[1])


def json_dumps(value):
    import json
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode("utf-8")


if __name__ == "__main__":
    unittest.main()
