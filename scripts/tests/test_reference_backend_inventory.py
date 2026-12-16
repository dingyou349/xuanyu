import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import sys
from _loader import load_script_module

SCRIPT = Path(__file__).parents[1] / "audit" / "reference-backend-inventory.py"
UPDATER = Path(__file__).parents[1] / "audit" / "update-backend-inventory-evidence.py"

class ReferenceBackendInventoryTests(unittest.TestCase):
    def module(self):
        module = load_script_module("reference_backend_inventory", SCRIPT)
        return module

    def fixture(self, root):
        path = root / "astropy/websrv/websample.py"
        path.parent.mkdir(parents=True)
        path.write_text("class Sample:\n    @cherrypy.expose\n    def scan(self):\n        pass\n    def helper(self):\n        pass\nclass Other:\n    @cherrypy.expose\n    def scan(self):\n        pass\n", encoding="utf-8")
        java = root / "astrostudysrv/astrostudy/src/main/java/demo/SampleController.java"
        java.parent.mkdir(parents=True)
        java.write_text('@RequestMapping("/predict")\npublic class SampleController {\n @RequestMapping(value="/scan", method=RequestMethod.POST)\n public Object scan(@RequestBody Object args) { return null; }\n}\n', encoding="utf-8")
        return path

    def test_extracts_exposed_methods_and_preserves_class_identity(self):
        module = self.module()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            rows = module.extract(root)
            self.assertEqual(len(rows), 3)
            self.assertEqual(len({row["id"] for row in rows}), 3)
            self.assertEqual([row["symbol"] for row in rows if row["language"] == "python"], ["Other.scan", "Sample.scan"])
            java = next(row for row in rows if row["language"] == "java")
            self.assertEqual(java["paths"], ["/predict/scan"])
            self.assertTrue(all(row["implementation"]["status"] == "pending" for row in rows))

    def test_extracts_called_expose_and_spring_method_with_only_a_class_path(self):
        module = self.module()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = self.fixture(root)
            source.write_text("class NewSrv:\n    @cherrypy.expose()\n    def read(self): pass\n", encoding="utf-8")
            java = next((root / "astrostudysrv").rglob("*.java"))
            java.write_text('@RequestMapping("/new")\npublic class SampleController {\n'
                            '  @GetMapping\n  public String index() { return ""; }\n}', encoding="utf-8")
            rows = module.extract(root)
            self.assertEqual({r["symbol"]: r["paths"] for r in rows},
                             {"NewSrv.read": [], "SampleController.index": ["/new"]})

    def test_current_audit_detects_mount_only_changes_and_uninventoried_services(self):
        module = self.module()
        with tempfile.TemporaryDirectory() as tmp, patch.object(sys, "path", [str(SCRIPT.parent), *sys.path]):
            root = Path(tmp)
            self.fixture(root)
            registry = root / "astropy/websrv/kentang/registry.py"
            registry.parent.mkdir()
            registry.write_text("KENTANG_SERVICE_SPECS = ["
                                "{'module':'websrv.websample','class_name':'Sample','mount':'/moved'},"
                                "{'module':'websrv.new','class_name':'NewSrv','mount':'/new'}]", encoding="utf-8")
            (registry.parents[1] / "webchartsrv.py").write_text("CORE_SERVICE_SPECS = []", encoding="utf-8")
            rows = module.extract(root)
            inventory = {"schemaVersion":1,"entries":rows}
            coverage = {"entries":[{"sourceId":row["id"],"referenceEndpoint":"/original/scan",
                                    "cases":[{"id":"default"}]} for row in rows if row["symbol"]=="Sample.scan"]}
            routes = module.python_mounts(root)
            self.assertEqual(routes[("astropy/websrv/websample.py","Sample")],"/moved")
            report = module.coverage_delta(inventory, coverage, rows, routes)
            self.assertEqual(report["unrepresentedServices"],["astropy/websrv/new.py:NewSrv"])
            self.assertEqual([item["current"] for item in report["routeChanges"]],[["/moved/scan"]])
            self.assertEqual(len(report["missingCoverage"]),2)
            self.assertEqual(report["affectedCases"],1)
            self.assertFalse(report["declarationsCovered"])

    def test_current_audit_rejects_mislabeled_or_incomplete_projection(self):
        module = self.module()
        with tempfile.TemporaryDirectory() as tmp, patch.object(sys, "path", [str(SCRIPT.parent), *sys.path]):
            root = Path(tmp)
            self.fixture(root)
            rows = module.extract(root)
            inventory = {"schemaVersion":1,"entries":rows}
            coverage = {"entries":[{"sourceId":rows[0]["id"],"referenceEndpoint":"/predict/scan","cases":[]}]}
            report = module.coverage_delta(inventory,coverage,rows,{})
            self.assertIn(rows[0]["id"],report["missingCoverage"])
            coverage["entries"][0]["cases"] = [{"id":"same"},{"id":"same"}]
            with self.assertRaisesRegex(ValueError,"duplicate"):
                module.coverage_delta(inventory,coverage,rows,{})
            comparison = {"schemaVersion":1,"total":2,"inventorySha256":"0"*64,"coverageSha256":"0"*64,
                          "published":True,"provisional":False,"referenceRevision":"1"*40}
            with self.assertRaisesRegex(ValueError,"digest"):
                module.read_projection("seed", lambda path: json.dumps(comparison).encode() if str(path).endswith("comparison.json") else b"{}")

    def test_offline_fingerprints_distinguish_artifacts_from_running_processes(self):
        module = self.module()
        with tempfile.TemporaryDirectory() as tmp:
            checkout = Path(tmp)
            project = checkout / "local/workspace/ref"
            jar = project / "astrostudysrv/astrostudyboot/target/astrostudyboot.jar"
            jar.parent.mkdir(parents=True)
            jar.write_bytes(b"first")
            first = module.offline_runtime(checkout, project)
            jar.write_bytes(b"second")
            second = module.offline_runtime(checkout, project)
            self.assertNotEqual(first["artifacts"],second["artifacts"])
            self.assertFalse(second["processArtifactIdentityVerified"])
            self.assertFalse(second["sourceBuildVerified"])

    def test_check_detects_source_drift_and_does_not_accept_unsupported_verified_claim(self):
        module = self.module()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = self.fixture(root)
            rows = module.extract(root)
            inventory = {"schemaVersion": 1, "entries": rows}
            module.check(inventory, rows, root)
            rows[0]["implementation"]["status"] = "verified"
            with self.assertRaisesRegex(ValueError, "evidence"):
                module.check(inventory, module.extract(root), root)
            rows[0]["implementation"]["status"] = "pending"
            path.write_text(path.read_text(encoding="utf-8") + "# changed\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "source drift"):
                module.check(inventory, module.extract(root), root)

    def test_java_protected_methods_and_comments_keep_true_route_locations(self):
        module = self.module()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            java = next((root / "astrostudysrv").rglob("*.java"))
            java.write_text('// @RequestMapping("/fake")\npublic class SampleController {\n /* @RequestMapping("/also-fake") */\n @RequestMapping("/real")\n protected String get() { return "// string"; }\n}\n', encoding="utf-8")
            rows = [row for row in module.extract(root) if row["language"] == "java"]
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["paths"], ["/real"])
            self.assertEqual(rows[0]["source"]["line"], 5)

    def test_inventory_evidence_keeps_stateful_pattern_separate_from_technique_replay(self):
        module = load_script_module("reference_backend_evidence", UPDATER)
        previous = {"status": "client-only", "engine": ["web/example.ts"],
                    "entrypoints": [], "tests": [], "notes": "old client lead"}
        overrides = module.override_table()
        for symbol in ("BaZiPatternController.pattern", "BaZiPatternController.update"):
            row = module.proposed(previous, overrides[symbol])
            self.assertEqual(row["status"], "identified")
            self.assertEqual(row["replayMode"], "stateful-http")
            self.assertIn("reference_techniques/bazi_pattern.rs", row["engine"][0]["reference"])
            self.assertIn("HTTP POST /api/v1/reference/java/bazi/pattern", row["entrypoints"][0]["reference"])
            self.assertEqual(row["historicalAudit"]["engine"], ["web/example.ts"])

        for symbol in ("PredictSrv.profection", "PredictSrv.solararc", "PredictSrv.planetaryarc",
                       "ModernChartController.chart", "ModernAstroSrv.relative", "LiuRengController.gods",
                       "CalcController.formula", "CalcController.calculate"):
            row = module.proposed(previous, overrides[symbol])
            self.assertEqual(row["status"], "identified")
            self.assertEqual(row["evidenceOrigin"], "reference-batch-candidate")
            self.assertTrue(row["engine"] and row["entrypoints"] and row["tests"] and row["fixtures"])

        protocol_routes = {
            "ModernChartController.chart": "modern/relative",
            "ModernAstroSrv.relative": "modern/python/relative",
            "CalcController.formula": "reference/java/calc/formula",
            "CalcController.calculate": "reference/java/calc/calculate",
            "CalcController.azimuth": "calc/azimuth",
            "WebCalcSrv.azimuth": "calc/python/azimuth",
            "PlanetariumController.state": "planetarium/state",
            "PlanetariumSrv.state": "planetarium/python/state",
            "GermanyTechController.midpoint": "germany/midpoint",
            "GermanyAstroSrv.midpoint": "germany/python/midpoint",
            "PredictiveController.pd": "predict/java/pd",
            "PredictSrv.pd": "predict/python/pd",
            "PredictiveController.zr": "predict/zr",
            "PredictSrv.zr": "predict/python/zr",
            "PredictiveController.profection": "predict/profection",
            "PredictiveController.solararc": "predict/solararc",
            "CeTianSrv.pan": "cetian/pan",
        }
        for symbol, route in protocol_routes.items():
            self.assertTrue(any(f"HTTP POST /api/v1/{route}" in entry
                                for entry in overrides[symbol]["entrypoints"]), symbol)
            self.assertTrue(overrides[symbol]["fixtures"], symbol)
        self.assertIn("predict/pd", overrides["PredictiveController.pd"]["notes"])
        self.assertIn("germany_flat", overrides["GermanyTechController.midpoint"]["notes"])

    def test_clock_stateful_coverage_uses_only_the_four_clock_routes(self):
        module = load_script_module("reference_backend_evidence", UPDATER)
        routes = {"time": "/common/time", "timeJson": "/common/tm", "timeDetail": "/common/tmdetail",
                  "prevmonth": "/common/prevmonth"}
        overrides = module.override_table()
        rows = {row["symbol"]: row for row in json.loads(module.INVENTORY.read_bytes())["entries"]}
        for method, path in routes.items():
            symbol = f"SystemController.{method}"
            with self.subTest(symbol=symbol):
                self.assertIn(symbol, overrides)
                self.assertEqual(rows[symbol]["paths"], [path])
                self.assertEqual(rows[symbol]["implementation"]["status"], "identified")
                self.assertEqual(rows[symbol]["implementation"]["replayMode"], "stateful-http")
                self.assertTrue(any(path in entry for entry in overrides[symbol]["entrypoints"]))
                self.assertIn("rust/xuanyu-service/test-data/system-clock-source.json", overrides[symbol]["fixtures"])
        clock_symbols = {symbol for symbol, row in overrides.items() if
                         "rust/xuanyu-service/test-data/system-clock-source.json" in row["fixtures"]}
        self.assertEqual(clock_symbols, {f"SystemController.{name}" for name in routes})

    def test_planetarium_index_is_a_calculation_even_though_the_old_audit_excluded_it(self):
        module = load_script_module("reference_backend_evidence", UPDATER)
        previous = {"status": "excluded", "engine": [], "entrypoints": [], "tests": [], "notes": "page"}
        row = module.proposed(previous, module.override_table().get("PlanetariumSrv.index"))
        self.assertEqual(row["status"], "identified")
        self.assertEqual(row["historicalAudit"]["classification"], "excluded")
        self.assertTrue(any("POST /api/v1/reference/python/planetarium/" in item["reference"]
                            for item in row["entrypoints"]))
        self.assertTrue(any("planetarium_index_preserves_the_mount_and_state_protocol" in item["reference"]
                            for item in row["tests"]))

    def test_sky_and_relationship_final_protocols_preserve_independent_source_evidence(self):
        module = load_script_module("reference_backend_evidence", UPDATER)
        overrides = module.override_table()
        for language, source in (("java", {
            "JdnController.date": "jdn/date", "JdnController.num": "jdn/num",
            "GermanyTechController.midpoint": "germany/midpoint", "ModernChartController.chart": "modern/relative",
            "Chart3DController.state": "chart3d/state", "PlanetariumController.state": "planetarium/state",
        }), ("python", {
            "WebJdnSrv.date": "jdn/date", "WebJdnSrv.num": "jdn/num",
            "GermanyAstroSrv.midpoint": "germany/midpoint", "ModernAstroSrv.relative": "modern/relative",
            "Chart3DSrv.state": "chart3d/state", "PlanetariumSrv.state": "planetarium/state",
        })):
            for symbol, action in source.items():
                with self.subTest(language=language, symbol=symbol):
                    row = overrides[symbol]
                    self.assertIn(f"HTTP POST /api/v1/reference/{language}/{action}", row["entrypoints"][0])
                    self.assertIn("rust/xuanyu-contract/src/reference_techniques/sky_protocol.rs::calculate", row["engine"])
                    self.assertIn(f"rust/xuanyu-contract/test-data/technique-http-{language}-sky-relative.json.gz",
                                  row["fixtures"])
                    self.assertIn("sky_and_relative_protocols_match_final_http_observations", " ".join(row["tests"]))
                    self.assertIn("构建关联仍未证明", row["notes"])

    def test_astroextra_sources_keep_distinct_final_protocols_and_recordings(self):
        module = load_script_module("reference_backend_evidence", UPDATER)
        overrides = module.override_table()
        inventory = json.loads((SCRIPT.parents[2] / "docs/verification/reference-backend-inventory.json")
                               .read_text(encoding="utf-8"))
        source_symbols = {row["symbol"] for row in inventory["entries"]}
        actions = (
            "analysis ashtakoota babylontables barbault bezzafigure chartdetails draconic "
            "eclipsedetail ephemeris greatconj harmonic jaynesprog jayprofection michon "
            "mundanecycles neroman planetcycles planetreturn prenatal_syzygy progressions "
            "relative relocation returns timelords transformchart transitevents zhufang zodiacsystems"
        ).split()
        for language, owner in (("java", "AstroExtraController"), ("python", "AstroExtraSrv")):
            for action in actions:
                with self.subTest(language=language, action=action):
                    method = "prenatalSyzygy" if language == "java" and action == "prenatal_syzygy" else action
                    symbol = f"{owner}.{method}"
                    self.assertIn(symbol, source_symbols)
                    row = overrides[symbol]
                    self.assertIn(f"HTTP POST /api/v1/astroextra/{language}/{action}", row["entrypoints"][0])
                    self.assertIn(
                        f"rust/xuanyu-contract/src/astroextra_reference_api.rs::calculate_{language}",
                        row["engine"],
                    )
                    self.assertIn(
                        f"rust/xuanyu-contract/test-data/technique-http-{language}-astroextra.json.gz",
                        row["fixtures"],
                    )
                    self.assertIn("astroextra_java_and_python_match_final_http_observations",
                                  " ".join(row["tests"]))

    def test_scan_sources_keep_their_final_http_evidence_and_original_engines(self):
        module = load_script_module("reference_backend_evidence", UPDATER)
        overrides = module.override_table()
        for owner, family, engine in (
            ("ElectionScanSrv", "electionscan", "rust/xuanyu-western/src/election_scan_engine.rs"),
            ("IndiaElectionScanSrv", "indiaelectionscan", "rust/xuanyu-india/src/india_election_scan.rs"),
            ("QizhengElectionScanSrv", "qizhengelectionscan", "rust/xuanyu-qizheng/src/qizheng_scan_api.rs"),
        ):
            for method in ("conditiontypes", "scan", "explain"):
                symbol = f"{owner}.{method}"
                with self.subTest(symbol=symbol):
                    row = overrides[symbol]
                    route = f"reference/python/{family}/{method}"
                    self.assertIn(f"HTTP POST /api/v1/{route}", row["entrypoints"][0])
                    self.assertTrue(any(item.startswith(engine) for item in row["engine"]))
                    self.assertIn("rust/xuanyu-contract/src/reference_techniques/scan_protocol.rs::calculate", row["engine"])
                    self.assertIn("rust/xuanyu-contract/test-data/technique-http-python-scans-final.json.gz", row["fixtures"])
                    self.assertIn("rust/xuanyu-contract/test-data/technique-http-python-scans-historical-types.json.gz", row["fixtures"])
                    self.assertIn("election_scan_protocols_match_final_http_observations", " ".join(row["tests"]))
                    self.assertIn("final_scan_protocols_reach_the_registered_native_wrapper", " ".join(row["tests"]))

    def test_india_sources_keep_distinct_final_protocols_and_event_boundaries(self):
        module = load_script_module("reference_backend_evidence", UPDATER)
        overrides = module.override_table()
        for language, owner in (("java", "IndiaChartController"), ("python", "IndiaAstroSrv")):
            for method, engine in (("chart", "india_engine.rs::compute_india_chart"),
                                   ("rectify", "india_rectification_scan.rs::rectify_scan")):
                with self.subTest(language=language, method=method):
                    row = overrides[f"{owner}.{method}"]
                    self.assertIn(f"HTTP POST /api/v1/reference/{language}/india/{method}", row["entrypoints"][0])
                    self.assertIn("rust/xuanyu-contract/src/reference_techniques/india_protocol.rs::calculate", row["engine"])
                    self.assertIn(f"rust/xuanyu-india/src/{engine}", row["engine"])
                    for suffix in ("final", "stability") + (("events",) if method == "rectify" else ()):
                        self.assertIn(f"rust/xuanyu-contract/test-data/technique-http-{language}-india-{suffix}.json.gz",
                                      row["fixtures"])
                    self.assertIn("india_protocols_match_final_http_observations", " ".join(row["tests"]))
                    self.assertIn("final_india_protocols_reach_the_registered_native_wrapper", " ".join(row["tests"]))
                    self.assertIn("构建关联仍未证明", row["notes"])

    def test_acg_sources_bind_complete_sharded_http_and_consumer_evidence(self):
        module = load_script_module("reference_backend_evidence", UPDATER)
        overrides = module.override_table()
        for language, owner, parts, width in (("java", "AcgController", 18, 4), ("python", "AcgSrv", 14, 3)):
            for action in ("acg", "acgpoint", "acgevent"):
                method = "chart" if owner == "AcgController" and action == "acg" else action
                with self.subTest(language=language, action=action):
                    row = overrides[f"{owner}.{method}"]
                    self.assertIn(f"HTTP POST /api/v1/reference/{language}/location/{action}", row["entrypoints"][0])
                    self.assertIn("rust/xuanyu-contract/src/reference_techniques/acg_protocol.rs::calculate", row["engine"])
                    self.assertIn("rust/xuanyu-western/src/acg_engine.rs::source_request", row["engine"])
                    for index in range(1, parts + 1):
                        self.assertIn(f"rust/xuanyu-contract/test-data/technique-http-{language}-acg-part-{index:0{width}}.json.gz", row["fixtures"])
                    self.assertIn(f"rust/xuanyu-contract/test-data/technique-http-{language}-acg-boundaries.json.gz", row["fixtures"])
                    self.assertIn("reference_acg_final_tests.rs", " ".join(row["tests"]))
                    self.assertIn("final_acg_protocols_and_legacy_consumers_reach_the_registered_native_wrapper", " ".join(row["tests"]))
                    self.assertIn("构建关联仍未证明", row["notes"])

if __name__ == "__main__":
    unittest.main()
