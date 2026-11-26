"""Behavioral tests for the limited, algorithm-free Horosa Skill adapter."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import concurrent.futures
import threading
import time
import urllib.request
import unittest


ROOT = Path(__file__).resolve().parents[2]
BRIDGE_PATH = ROOT / "backend/skill-bridge/bridge.py"
if BRIDGE_PATH.is_file():
    _spec = importlib.util.spec_from_file_location("horosa_skill_bridge", BRIDGE_PATH)
    bridge = importlib.util.module_from_spec(_spec)
    _spec.loader.exec_module(bridge)
else:
    bridge = None


def request(technique="astrochart", **input_values):
    return {"schema": "horosa.technique.v1", "requestId": "trial-request-1", "technique": technique,
            "input": {"date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
                      "lat": "30n00", "lon": "120e00", "gender": 1, **input_values}}


def envelope(data=None):
    return {"ok": True, "version": "0.8.0", "tool": "horosa_astro_chart", "input_normalized": {"zone": "+08:00"},
            "data": {"chart": {"objects": [{"id": "Sun", "lon": 280.1}]},
                     "export_snapshot": {"export_text": "[行星]\n太阳 280.1", "missing_selected_sections": [],
                                         "sections": [{"index": 1, "title": "行星", "body": "太阳 280.1", "included": True}]},
                     "technique_card": {"compute": {"matches_declaration": True}}, **(data or {})},
            "warnings": []}


class SkillBridgeContractTests(unittest.TestCase):
    def setUp(self):
        self.assertIsNotNone(bridge, "The limited skill bridge must implement the agreed technique contract")

    def test_only_the_four_pilot_techniques_are_callable(self):
        self.assertEqual({row["id"] for row in bridge.PILOT["techniques"]},
                         {"astrochart", "bazi", "solarreturn", "rizi"})
        for change in ({"technique": "__import__"}, {"schema": "unknown"}, {"requestId": ""},
                       {"input": []}, {"extra": "not allowed"}):
            with self.subTest(change=change), self.assertRaises(bridge.BridgeError):
                bridge.validate_request({**request(), **change})

    def test_solar_return_requires_explicit_target_and_location(self):
        with self.assertRaises(bridge.BridgeError):
            bridge.validate_request(request("solarreturn"))
        value = request("solarreturn", datetime="2026-01-01 12:00:00", dirZone="+08:00", dirLat="30n00", dirLon="120e00")
        self.assertEqual(bridge.validate_request(value)["input"], value["input"])

    def test_contract_keeps_raw_data_input_and_export_from_the_same_run(self):
        source = envelope()
        original = copy.deepcopy(source)
        req = request()
        result = bridge.normalize_result(req, source, {"provider": "horosa-skill", "packageVersion": "0.51.0", "sourceHash": "a" * 64})
        self.assertEqual(result["requestId"], req["requestId"])
        self.assertEqual(result["input"], req["input"])
        self.assertEqual(result["data"]["chart"], source["data"]["chart"])
        self.assertEqual(result["export"]["text"], "[行星]\n太阳 280.1")
        self.assertEqual(result["export"]["sections"][0]["body"], "太阳 280.1")
        self.assertTrue(result["complete"])
        self.assertEqual(source, original, "Normalizing must not change the authoritative skill result")

    def test_failures_missing_raw_data_and_budget_cuts_are_not_success(self):
        for source in ({**envelope(), "ok": False, "error": {"code": "runtime.starting", "message": "尚未就绪"}},
                       envelope({"chart": {"objects": []}}),
                       envelope({"response_view": {"view": "reading", "raw_fields_omitted": ["chart"]}})):
            with self.subTest(source=source), self.assertRaises(bridge.BridgeError):
                bridge.normalize_result(request(), source, {"provider": "horosa-skill"})
        source = envelope()
        source["data"]["export_snapshot"]["missing_selected_sections"] = ["古典格局"]
        result = bridge.normalize_result(request(), source, {"provider": "horosa-skill"})
        self.assertFalse(result["complete"])
        self.assertEqual(result["export"]["missingSections"], ["古典格局"])

    def test_rizi_preserves_explicit_selected_day_and_person_boundaries(self):
        req = {"schema": "horosa.technique.v1", "requestId": "rizi-request", "technique": "rizi", "input": {
            "event": "marriage", "year": 2026, "topN": 20, "selectedYmd": "2026-05-12", "after23NewDay": 0,
            "lateZiHourUseNextDay": 1, "persons": [{"id": "self", "role": "self", "date": "1990-01-01",
                                                    "time": "23:30:00", "zone": "+05:30", "gender": 0}]}}
        validated = bridge.validate_request(req)
        self.assertEqual(validated["input"], req["input"])
        for change in ({"year": 0}, {"topN": 367}, {"persons": []}, {"selectedYmd": "2025-05-12"},
                       {"after23NewDay": "maybe"}):
            with self.subTest(change=change), self.assertRaises(bridge.BridgeError):
                bridge.validate_request({**req, "input": {**req["input"], **change}})

    def test_upstream_source_drift_is_rejected_before_computation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "module.py").write_text("original", encoding="utf-8")
            import hashlib
            lock = {"files": {"module.py": hashlib.sha256(b"original").hexdigest()}}
            self.assertTrue(bridge.verify_source(root, lock))
            (root / "module.py").write_text("changed", encoding="utf-8")
            with self.assertRaises(bridge.BridgeError):
                bridge.verify_source(root, lock)

    def test_partial_bazi_return_and_selected_day_cannot_be_complete(self):
        for kind, data in (("bazi", {"bazi": {}}), ("solarreturn", {"date": "2026-01-01"}),
                           ("rizi", {"result": {"list": [{"ymd": "2026-05-12"}]}, "persons": [],
                                     "selectedYmd": "2026-05-12", "day": None})):
            with self.subTest(kind=kind), self.assertRaises(bridge.BridgeError):
                bridge.normalize_result(request(kind), envelope(data), {"provider": "horosa-skill"})

    def test_rizi_rejects_invalid_birth_facts_and_duplicate_person_ids(self):
        person = {"id": "self", "role": "self", "date": "1990-01-01", "time": "23:30:00", "zone": "+05:30", "gender": 0}
        req = request("rizi", year=2026, topN=20, event="marriage", persons=[person], after23NewDay=1, lateZiHourUseNextDay=1)
        for patch in ({"date": "1990-02-30"}, {"time": "24:01:00"}, {"zone": "+14:30"}, {"id": ""}):
            with self.subTest(patch=patch), self.assertRaises(bridge.BridgeError):
                bridge.validate_request({**req, "input": {**req["input"], "persons": [{**person, **patch}]}})
        with self.assertRaises(bridge.BridgeError):
            bridge.validate_request({**req, "input": {**req["input"], "persons": [person, person]}})

    def test_parallel_ai_requests_are_queued_without_running_shared_service_concurrently(self):
        class Runtime:
            active = 0
            peak = 0
            def run(self, req):
                self.active += 1
                self.peak = max(self.peak, self.active)
                time.sleep(0.05)
                self.active -= 1
                return {"requestId": req["requestId"]}
        runtime = Runtime()
        server = bridge.create_server(runtime, 0)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            def post(index):
                req = {**request(), "requestId": f"parallel-{index}"}
                http = urllib.request.Request(f"http://127.0.0.1:{server.server_port}/api/v1/techniques/run",
                    data=json.dumps(req).encode(), headers={"Content-Type": "application/json"})
                with urllib.request.urlopen(http, timeout=5) as response:
                    return json.load(response)
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                self.assertEqual(list(pool.map(post, (1, 2))), [{"requestId": "parallel-1"}, {"requestId": "parallel-2"}])
            self.assertEqual(runtime.peak, 1)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)


if __name__ == "__main__":
    unittest.main()
