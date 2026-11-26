"""Exercise final-capture extraction guards with small synthetic recordings."""
import base64
import copy
import gzip
import hashlib
import importlib.util
import json
from collections import Counter
from pathlib import Path
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location(
    "final_astrology_extractor", ROOT / "scripts/audit/extract-final-astrology-java.py")
extractor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(extractor)


def packed(value):
    return gzip.compress(json.dumps(value, ensure_ascii=False).encode("utf8"), mtime=0)


def synthetic_capture(mutate=None):
    old = {"cases": []}
    prior = {"cases": []}
    plans, events = [], []
    for ident in extractor.IDS:
        index = extractor.SIDEREAL_INDICES.get(ident, 0)
        objects = [{"id": f"Other{i}"} for i in range(index)]
        objects.append({"id": "LifeMasterDeg74", **{field: 1 for field in extractor.LIFE_FIELDS}})
        result = {"chart": {"objects": objects}, "predictives": {"firdaria": [1], "yearsystem129": [2]}}
        final = copy.deepcopy(result)
        del final["predictives"]["yearsystem129"]
        if ident in extractor.SIDEREAL_INDICES:
            for field in extractor.LIFE_FIELDS:
                final["chart"]["objects"][index][field] = 3
        request = {"kind": "astrology", "params": {"case": ident}}
        wire_request = {"endpoint": "/chart", "body": {"case": ident}}
        old["cases"].append({"id": ident, "status": 200, "request": request,
                             "response": {"result": result}})
        prior["cases"].append({"id": ident, "group": "astrology", "request": copy.deepcopy(request),
                               "patches": []})
        plans.append({"suite": extractor.SUITE, "id": ident, "original": copy.deepcopy(request),
                      "request": copy.deepcopy(wire_request)})
        raw_body = f"response-{ident}".encode()
        events.extend([
            {"event": "request-start", "suite": extractor.SUITE, "id": ident, "request": wire_request},
            {"event": "response", "suite": extractor.SUITE, "id": ident, "httpStatus": 200,
             "rawBodyBase64": base64.b64encode(raw_body).decode(),
             "rawBodySha256": hashlib.sha256(raw_body).hexdigest()},
            {"event": "decoded", "suite": extractor.SUITE, "id": ident, "decodeError": None,
             "decodedJson": {"ResultCode": 0, "Result": final}},
        ])
    if mutate:
        mutate(old, prior, plans, events)
    old_bytes = packed(old)
    old_sha = extractor.digest(old_bytes)
    old_key = "rust/server-rs/tests/goldens/astrology.json.gz"
    prior["oldFixtureHashes"] = {old_key: old_sha}
    prior_bytes = packed(prior)
    manifest = {"event": "manifest", "format": "horosa-reference-final-jsonl-v1", "cases": plans,
                "inputHashes": {old_key: old_sha}, "sourceBuildVerified": False,
                "processArtifactIdentityVerified": False}
    completion = {"event": "completion", "complete": True, "referenceSnapshotUnchanged": True,
                  "planned": 25, "started": 25, "responded": 25, "decoded": 25, "errors": 0}
    raw = "\n".join(json.dumps(row) for row in [manifest, *events, completion]).encode("utf8")
    capture_bytes = gzip.compress(raw, mtime=0)
    inputs = {extractor.CAPTURE: capture_bytes, extractor.OLD: old_bytes, extractor.OVERLAY: prior_bytes}
    digests = {"CAPTURE_GZ_SHA256": extractor.digest(capture_bytes), "CAPTURE_SHA256": extractor.digest(raw),
               "OLD_SHA256": old_sha, "OVERLAY_SHA256": extractor.digest(prior_bytes)}

    def read_frozen(path, expected):
        data = inputs[path]
        extractor.require(extractor.digest(data) == expected, "synthetic digest mismatch")
        return data

    with patch.multiple(extractor, **digests), patch.object(extractor, "read_frozen", side_effect=read_frozen):
        return extractor.build()


class FinalAstrologyExtractionTests(unittest.TestCase):
    def test_all_cases_keep_their_exact_reviewed_patch_scope(self):
        result = synthetic_capture()
        operations = Counter(p["op"] for case in result["cases"] for p in case["patches"])
        self.assertEqual(result["caseCount"], 25)
        self.assertEqual(operations, {"remove": 25, "replace": 24})
        self.assertEqual(extractor.encode(result), extractor.encode(result))

    def test_rejects_unreviewed_extra_final_field(self):
        def mutate(old, prior, plans, events):
            events[2]["decodedJson"]["Result"]["unexpected"] = True
        with self.assertRaisesRegex(ValueError, "unreviewed complete final tree difference"):
            synthetic_capture(mutate)

    def test_rejects_changed_final_object_identity(self):
        def mutate(old, prior, plans, events):
            events[2]["decodedJson"]["Result"]["chart"]["objects"][0]["id"] = "Different"
        with self.assertRaisesRegex(ValueError, "object identity/order drift"):
            synthetic_capture(mutate)

    def test_rejects_changed_original_request(self):
        def mutate(old, prior, plans, events):
            plans[0]["original"]["params"]["case"] = "changed"
        with self.assertRaisesRegex(ValueError, "original request drift"):
            synthetic_capture(mutate)

    def test_rejects_stale_prior_overlay_before_value(self):
        def mutate(old, prior, plans, events):
            prior["cases"][0]["patches"].append({"op": "replace", "path": "/predictives/firdaria",
                                                  "before": [999], "after": [1]})
        with self.assertRaisesRegex(ValueError, "prior old value drift"):
            synthetic_capture(mutate)

    def test_rejects_changed_response_bytes(self):
        def mutate(old, prior, plans, events):
            events[1]["rawBodySha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "response digest drift"):
            synthetic_capture(mutate)

    def test_exact_comparator_distinguishes_booleans_and_array_order(self):
        self.assertFalse(extractor.same(True, 1))
        self.assertFalse(extractor.same([1, 2], [2, 1]))
        self.assertTrue(extractor.same({"n": 1}, {"n": 1.0}))


if __name__ == "__main__":
    unittest.main()
