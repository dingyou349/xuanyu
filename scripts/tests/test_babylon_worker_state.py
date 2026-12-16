import gzip
import importlib
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audit"))
probe = importlib.import_module("replay-babylon-worker-state")


class BabylonWorkerStateTest(unittest.TestCase):
    def test_all_fields_and_exact_numbers_determine_state(self):
        cold = probe.parse('{"paths":[{"decl":1.00000000000000001}],"extra":true}')
        warm = probe.parse('{"paths":[{"decl":1.00000000000000002}],"extra":true}')
        self.assertEqual(probe.classify(warm, cold, warm), "used-worker")
        with self.assertRaises(ValueError):
            probe.classify({**cold, "extra": 1}, cold, warm)
        with self.assertRaises(ValueError):
            probe.classify(cold, cold, cold)

    def test_formal_response_is_bound_to_candidate_run_and_original_request(self):
        request = b'{"endpoint":"astroextra/java/babylontables","params":{"date":"1950/01/01"}}'
        response = b'{"ResultCode":0,"Result":{"paths":[]}}'
        original = {"requestText": '{"date":"1950/01/01"}', "requestSha256": "f"*64,
                    "decodedSha256": "a"*64}
        with tempfile.TemporaryDirectory() as directory:
            run = Path(directory)
            for name, data in [("requests/12.json", request), ("responses/12.json.gz", gzip.compress(response))]:
                path = run / "reference-techniques" / name
                path.parent.mkdir(parents=True)
                path.write_bytes(data)
            identity = {"sha256": "b"*64, "pid": 123, "port": 18901, "startTicks": "4321"}
            row = {"sourceId": probe.SOURCE, "id": probe.CASE, "httpStatus": 200, "status": "failed",
                   "requestSha256": original["requestSha256"], "referenceSha256": original["decodedSha256"],
                   "candidateRequestSha256": probe.digest(request), "candidateResponseSha256": probe.digest(response),
                   "candidateRoute": {"adapter": "native-endpoint", "endpoint": "astroextra/java/babylontables"},
                   "evidence": {"request": "requests/12.json", "response": "responses/12.json.gz"}}
            gate = {"id": "reference-techniques", "complete": True, "status": "failed", "referenceRevision": "rev",
                    "candidateIdentity": {"beforeVerified": True, "afterVerified": True},
                    "inputSnapshot": {"unchanged": True}, "identityBefore": {"ok": True, "observed": identity},
                    "identityAfter": {"ok": True, "observed": dict(identity)}, "cases": [row]}
            def read():
                (run / "summary.json").write_text(json.dumps({"gates": [gate]}), encoding="utf-8")
                return probe.candidate_evidence(run, "rev", original)
            self.assertEqual(read()[0], {"ResultCode": 0, "Result": {"paths": []}})
            gate["identityAfter"]["observed"]["pid"] = 124
            with self.assertRaises(ValueError):
                read()
            gate["identityAfter"]["observed"]["pid"] = 123
            row["candidateResponseSha256"] = "0"*64
            with self.assertRaises(ValueError):
                read()


if __name__ == "__main__":
    unittest.main()
