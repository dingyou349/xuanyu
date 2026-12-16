"""The seed exporter authenticates the complete projection before stripping responses."""
import gzip
import hashlib
import importlib
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audit"))
exporter = importlib.import_module("export-technique-seeds")
audit = importlib.import_module("reference-technique-coverage")


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def encoded(value):
    return json.dumps(value, ensure_ascii=False).encode()


class TestTechniqueSeeds(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.output = self.root / "requests.json.gz"
        self.source = {"path": "handler.java", "sha256": "f" * 64}
        self.inventory = {"schemaVersion": 1, "sourceRoot": "/reference", "entries": [
            {"id": "java:source", "language": "java", "source": self.source, "paths": ["/one"]}]}
        self.report = {"schemaVersion": 1, "published": True, "provisional": False, "referenceRevision": "a" * 40,
                       "sourceReportSha256": ["b" * 64, "c" * 64], "seedCoverageSha256": "e" * 64,
                       "releasePassed": 2, "total": 2}
        self.shard = {"meta": {"caseCount": 2, "planned": 2, "complete": True, "faults": 0, "source": "java-direct",
                              "sourceUnchanged": True, "inputsUnchanged": True, "processArtifactIdentityVerified": True,
                              "runtimeUnchanged": True, "sourceBuildVerified": True, "referenceRoot": "/reference",
                              "referenceRevision": self.report["referenceRevision"], "sourceHashes": {"handler.java": "f" * 64},
                              "orderedSourceReports": self.report["sourceReportSha256"], "seedCoverageSha256": "e" * 64,
                              "upstreamAssertions": {"passed": 1, "failed": 0}}, "cases": []}
        self.entry = {"sourceId": "java:source", "referenceKind": "java-direct", "referenceEndpoint": "/one",
                      "candidate": {"adapter": "native-endpoint", "endpoint": "one"}, "cases": []}
        self.coverage = {"schemaVersion": 1, "inventoryAnchorSha256": audit.inventory_anchor_sha256(self.inventory),
                         "entries": [self.entry]}
        for index, name in enumerate(["z", "a"]):
            text = '{"值": ' + str(index) + '}'
            row = {"id": "java:source::" + name, "endpoint": "/one", "requestText": text,
                   "requestSha256": digest(text.encode()), "decodedText": "discard this", "rawBodyBase64": "abc"}
            self.shard["cases"].append(row)
            self.entry["cases"].append({"id": name, "scenarios": ["default"], "comparison": {"mode": "full-json"},
                                        "formalRequestSha256": row["requestSha256"],
                                        "recording": {"id": row["id"], "index": index,
                                                      "path": "target/projected/techniques-java-000.json.gz"}})
        self.shard["cases"][0]["upstreamCase"] = {"id": "u1"}

    def prepare(self):
        data = gzip.compress(encoded(self.shard))
        (self.root / "techniques-java-000.json.gz").write_bytes(data)
        for item in self.entry["cases"]:
            item["recording"]["sha256"] = digest(data)
        for name, obj in [("coverage", self.coverage), ("inventory", self.inventory)]:
            data = encoded(obj)
            (self.root / (name + ".json")).write_bytes(data)
            self.report[name + "Sha256"] = digest(data)
        raw = encoded(self.report)
        (self.root / "comparison.json").write_bytes(raw)
        return digest(raw)

    def export(self):
        return exporter.export_projection(self.root, self.output, self.prepare())

    def test_preserves_requests_and_policy_in_order_without_responses(self):
        result = self.export()
        self.assertEqual(result["total"], 2)
        entries = json.loads(gzip.decompress(self.output.read_bytes()))["entries"]
        self.assertEqual(entries[0]["candidate"], self.entry["candidate"])
        self.assertEqual([x["id"] for x in entries[0]["cases"]], ["z", "a"])
        for index, case in enumerate(entries[0]["cases"]):
            self.assertEqual(case, {**{k: self.entry["cases"][index][k] for k in ("id", "comparison", "scenarios")},
                                    **{k: v for k, v in self.shard["cases"][index].items()
                                       if k in ("requestText", "requestSha256", "upstreamCase")}})

    def test_rejects_inconsistent_evidence_before_writing(self):
        for obj, key, value in [(self.report, "releasePassed", 1), (self.coverage, "inventoryAnchorSha256", "0" * 64),
                                (self.shard["meta"], "source", "python-direct"),
                                (self.shard["cases"][0], "id", "other::z"),
                                (self.shard["cases"][0], "requestText", "{}"),
                                (self.entry["cases"][0]["recording"], "id", "other::z"),
                                (self.entry["cases"][0], "formalRequestSha256", "0" * 64),
                                (self.shard["meta"], "sourceHashes", {})]:
            with self.subTest(key=key):
                original = obj[key]
                obj[key] = value
                with self.assertRaises(ValueError):
                    self.export()
                self.assertFalse(self.output.exists())
                obj[key] = original

    def test_rejects_reordered_shard_even_if_the_rows_are_valid(self):
        self.entry["cases"].reverse()
        with self.assertRaises(ValueError):
            self.export()

    def test_rejects_digest_drift(self):
        for name in ("comparison.json", "inventory.json", "coverage.json", "techniques-java-000.json.gz"):
            with self.subTest(name=name):
                expected = self.prepare()
                with (self.root / name).open("ab") as stream:
                    stream.write(b" ")
                with self.assertRaises(ValueError):
                    exporter.export_projection(self.root, self.output, expected)


if __name__ == "__main__":
    unittest.main()
