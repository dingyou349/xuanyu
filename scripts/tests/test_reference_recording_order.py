"""Source-order diagnostics must preserve unknown history and verify the selected recording."""
from datetime import datetime, timezone, timedelta
import gzip
import hashlib
import importlib
import io
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

with patch.object(sys, "path", [str(Path(__file__).resolve().parents[1] / "audit"), *sys.path]):
    audit = importlib.import_module("inspect-reference-recording-order")


def listener(pid, port):
    return {"pid": pid, "port": port, "startTicks": "1234567", "executablePath": "C:/tools/reference.exe",
            "sha256": "b" * 64, "listeners": [{"pid": pid, "address": "127.0.0.1", "port": port}]}


class RecordingOrderTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.release = {"referenceRevision": "a" * 40}
        self.entries = []
        self.python = listener(23, 18890)
        self.reference = listener(31, 19990)
        self.add("one", 0, 2, self.python)
        self.add("focus", 3, 5, self.python)
        self.add("overlap", 4, 8, self.python)
        self.add("later", 9, 10, self.python)
        self.add("paired-java", 0, 1, self.reference, python=self.python)
        self.add("unverified", 0, 2, self.python, stable=False)
        self.add("other", 0, 1, dict(self.python, startTicks="2345678"))

    def add(self, name, start, end, pid, python=None, stable=True):
        rt = {"process": pid}
        if python:
            rt["pairedPython"] = python
        path = self.root / (name + ".json.gz")
        old = datetime(2026, 1, 1, tzinfo=timezone.utc)
        body = {"meta": {"complete": True, "runtimeUnchanged": stable,
                "referenceRevision": self.release["referenceRevision"], "caseCount": 2,
                "startedUtc": (old + timedelta(seconds=start)).isoformat(),
                "finishedUtc": (old + timedelta(seconds=end)).isoformat(),
                "source": "java-direct" if python else "python-direct",
                "snapshotBefore": {"runtime": rt}, "snapshotAfter": {"runtime": rt}, "runtimeIdentity": rt},
                "cases": [{"id": "other", "padding": "x" * 150000},
                          {"id": name, "endpoint": "/x", "requestSha256": "r", "decodedSha256": "s",
                           "httpStatus": 200}]}
        raw = gzip.compress(json.dumps(body).encode(), mtime=0)
        path.write_bytes(raw)
        self.entries.append({"sourceId": "src", "referenceEndpoint": "/x", "cases": [
            {"id": name, "recording": {"id": name, "path": path.name, "sha256": hashlib.sha256(raw).hexdigest(),
                                      "index": 1}}]})

    def run_report(self, case="focus"):
        return audit.inspect(self.release, {"entries": self.entries}, self.root, "src", case, True)

    def test_only_evidenced_order_and_listener_relationships(self):
        report = self.run_report()
        self.assertTrue(report["diagnosticOnly"])
        later = self.run_report("later")["lookup"]
        self.assertEqual((later["fullReplayIndex"], later["index"]), (3, 1))
        self.assertIsNone(report["lookup"]["caseTimestamp"])
        same = {row["path"]: row for row in report["sameListenerShards"]}
        self.assertEqual({k: s["intervalRelativeToTarget"] for k, s in same.items()},
                         {"one.json.gz": "before", "focus.json.gz": "target", "later.json.gz": "after",
                          "overlap.json.gz": "overlapping-or-touching"})
        self.assertEqual(same["focus.json.gz"]["overlapsInSameProcess"], ["overlap.json.gz"])
        self.assertEqual(same["focus.json.gz"]["recordedOrder"][0], {"index": 0, "unindexedInActiveScope": True,
                         "caseTimestamp": None, "intervalRelativeToTargetCase": "unknown"})
        self.assertEqual(report["unverifiedListenerShards"], ["unverified.json.gz"])
        self.assertEqual(report["otherIdentifiedListeners"], ["other.json.gz", "paired-java.json.gz"])
        self.assertEqual(report["sharedPythonDependencies"][0]["downstreamCallOrder"], "unknown")

    def change_recording(self, name, edit):
        path = self.root / (name + ".json.gz")
        document = json.loads(gzip.decompress(path.read_bytes()))
        edit(document)
        raw = gzip.compress(json.dumps(document).encode(), mtime=0)
        path.write_bytes(raw)
        entry = next(e for e in self.entries if e["cases"][0]["id"] == name)
        entry["cases"][0]["recording"]["sha256"] = hashlib.sha256(raw).hexdigest()

    def add_times(self, name, pairs, marker=True):
        def stamp(seconds):
            return "2026-01-01T00:00:%06.3fZ" % seconds

        def edit(doc):
            if marker:
                doc["meta"]["caseTiming"] = "utc-request-window-v1"
            for row, (start, end) in zip(doc["cases"], pairs):
                row.update(startedUtc=stamp(start), finishedUtc=stamp(end))
        self.change_recording(name, edit)

    def test_windows_include_unindexed_calls_and_cross_shard_overlap(self):
        self.add_times("focus", [(3, 3.5), (4, 4.5)])
        self.add_times("overlap", [(4.5, 5), (5.2, 6)])
        self.add_times("one", [(.1, .2), (.2, 1.9)])
        self.add_times("other", [(2, 1), (9, 8)])  # Different listener; rows are out of scope.
        report = self.run_report()
        window = report["lookup"]["caseTimestamp"]
        self.assertEqual(window, {"startedUtc": "2026-01-01T00:00:04.000Z", "finishedUtc": "2026-01-01T00:00:04.500Z"})
        groups = {h["path"]: h["recordedOrder"] for h in report["sameListenerShards"]}
        relation = lambda g: [r["intervalRelativeToTargetCase"] for r in groups[g + ".json.gz"]]
        self.assertTrue(groups["focus.json.gz"][0]["unindexedInActiveScope"])
        self.assertEqual(relation("focus"), ["before", "overlapping-or-touching"])
        self.assertEqual(relation("overlap"), ["overlapping-or-touching", "after"])
        self.assertEqual(relation("one"), ["before", "before"])
        self.assertEqual(relation("later"), ["unknown", "unknown"])
        self.assertEqual(report["sharedPythonDependencies"][0]["downstreamCallOrder"], "unknown")

    def test_without_marker_row_looking_timestamps_remain_unknown(self):
        self.add_times("focus", [(3, 3.5), (4, 4.5)], marker=False)
        self.assertIsNone(self.run_report()["lookup"]["caseTimestamp"])

    def test_target_batch_rows_after_lookup_are_validated_and_visible(self):
        self.add_times("focus", [(3, 3.5), (4, 4.5)])
        entry = next(e for e in self.entries if e["cases"][0]["id"] == "focus")
        self.change_recording("focus", lambda d: d["cases"][0].update(
            id="focus", endpoint="/x", requestSha256="r", decodedSha256="s", httpStatus=200))
        entry["cases"][0]["recording"]["index"] = 0
        self.assertEqual(next(h for h in self.run_report()["sameListenerShards"]
            if h["path"] == "focus.json.gz")["recordedOrder"][1]["intervalRelativeToTargetCase"], "after")
        self.change_recording("focus", lambda d: d["cases"][-1].pop("finishedUtc"))
        with self.assertRaisesRegex(ValueError, "window"):
            audit.inspect(self.release, {"entries": self.entries}, self.root, "src", "focus", False)

    def test_invalid_target_windows_rejected_without_row_expansion(self):
        edits = [
            lambda d: d["cases"][0].pop("startedUtc"),
            lambda d: d["cases"][1].update(finishedUtc="2026-01-01T00:00:10.000Z"),
            lambda d: d["cases"][0].update(finishedUtc="2026-01-01T00:00:04.100Z"),
            lambda d: d["cases"][0].update(finishedUtc="invalid"),
            lambda d: d["cases"][1].update(startedUtc="2026-01-01T00:00:04.900Z"),
            lambda d: d["cases"][0].update(startedUtc="2026-01-01T00:00:02.999Z"),
            lambda d: d["cases"].append(dict(d["cases"][-1])),
            lambda d: d["cases"].pop(),
        ]
        for edit in edits:
            self.add_times("focus", [(3, 3.5), (4, 4.5)])
            original = (self.root / "focus.json.gz").read_bytes()
            try:
                with self.subTest(edit=edit):
                    self.change_recording("focus", edit)
                    with self.assertRaises(ValueError):
                        audit.inspect(self.release, {"entries": self.entries}, self.root, "src", "focus", False)
            finally:
                (self.root / "focus.json.gz").write_bytes(original)

    def test_digest_and_physical_row_identity_fail_closed(self):
        target = self.root / "focus.json.gz"
        target.write_bytes(target.read_bytes() + b"changed")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            self.run_report()
        self.entries = [self.entries[0]]
        self.entries[0]["cases"][0]["recording"]["id"] = "incorrect"
        with self.assertRaisesRegex(ValueError, "identity"):
            self.run_report("one")

    def test_timestamp_boundaries_and_unsupported_headers(self):
        t = datetime.now(timezone.utc)
        self.assertEqual(audit.chronology((t, t), (t, t)), "overlapping-or-touching")
        self.assertEqual(audit.chronology(None, (t, t)), "unknown")
        self.assertIsNone(audit.interval({"startedUtc": "2026-01-01", "finishedUtc": "2026-01-02"}))
        with self.assertRaisesRegex(ValueError, "metadata"):
            audit.Recording(io.StringIO('{"cases":[]}')).header()

    def test_listener_fingerprint_requires_complete_consistent_loopback_identity(self):
        self.assertIsNone(audit.process_key(dict(self.python, startTicks=None)))
        self.assertIsNone(audit.process_key(dict(self.python, listeners=[])))
        self.assertNotEqual(audit.process_key(self.python), audit.process_key(dict(self.python, startTicks="2345678")))
        self.assertEqual(audit.process_key(self.python),
                         audit.process_key(dict(self.python, executablePath="c:\\TOOLS\\reference.exe")))


if __name__ == "__main__":
    unittest.main()
