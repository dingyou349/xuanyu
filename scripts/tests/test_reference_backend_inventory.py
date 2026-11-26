import importlib.util
import json
from pathlib import Path
import tempfile
import unittest


SCRIPT = Path(__file__).parents[1] / "audit" / "reference-backend-inventory.py"
UPDATER = Path(__file__).parents[1] / "audit" / "update-backend-inventory-evidence.py"


class ReferenceBackendInventoryTests(unittest.TestCase):
    def module(self):
        spec = importlib.util.spec_from_file_location("reference_backend_inventory", SCRIPT)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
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

    def test_inventory_evidence_never_promotes_candidates_or_calls_pattern_storage_an_engine(self):
        spec = importlib.util.spec_from_file_location("reference_backend_evidence", UPDATER)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        previous = {"status": "client-only", "engine": ["web/example.ts"],
                    "entrypoints": [], "tests": [], "notes": "old client lead"}
        for symbol in ("BaZiPatternController.pattern", "BaZiPatternController.update"):
            row = module.proposed({"symbol": symbol}, previous, None)
            self.assertEqual(row["status"], "out-of-scope")
            self.assertEqual(row["engine"], [])
            self.assertEqual(row["entrypoints"], [])
            self.assertEqual(row["historicalAudit"]["engine"], ["web/example.ts"])
            self.assertIn("localStorage", row["notes"])

        overrides = module.override_table()
        for symbol in ("PredictSrv.profection", "PredictSrv.solararc", "PredictSrv.planetaryarc",
                       "ModernChartController.chart", "ModernAstroSrv.relative", "LiuRengController.gods"):
            row = module.proposed({"symbol": symbol}, previous, overrides[symbol])
            self.assertEqual(row["status"], "identified")
            self.assertEqual(row["evidenceOrigin"], "reference-batch-candidate")
            self.assertTrue(row["engine"] and row["entrypoints"] and row["tests"] and row["fixtures"])

        protocol_routes = {
            "ModernChartController.chart": "modern/relative",
            "ModernAstroSrv.relative": "modern/python/relative",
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

    def test_sky_and_relationship_final_protocols_preserve_independent_source_evidence(self):
        spec = importlib.util.spec_from_file_location("reference_backend_evidence", UPDATER)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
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
                    self.assertIn("rust/horosa-contract/src/reference_techniques/sky_protocol.rs::calculate", row["engine"])
                    self.assertIn(f"rust/horosa-contract/test-data/technique-http-{language}-sky-relative.json.gz",
                                  row["fixtures"])
                    self.assertIn("sky_and_relative_protocols_match_final_http_observations", " ".join(row["tests"]))
                    self.assertIn("构建关联仍未证明", row["notes"])

    def test_astroextra_sources_keep_distinct_final_protocols_and_recordings(self):
        spec = importlib.util.spec_from_file_location("reference_backend_evidence", UPDATER)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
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
                        f"rust/horosa-contract/src/astroextra_reference_api.rs::calculate_{language}",
                        row["engine"],
                    )
                    self.assertIn(
                        f"rust/horosa-contract/test-data/technique-http-{language}-astroextra.json.gz",
                        row["fixtures"],
                    )
                    self.assertIn("astroextra_java_and_python_match_final_http_observations",
                                  " ".join(row["tests"]))

    def test_scan_sources_keep_their_final_http_evidence_and_original_engines(self):
        spec = importlib.util.spec_from_file_location("reference_backend_evidence", UPDATER)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        overrides = module.override_table()
        for owner, family, engine in (
            ("ElectionScanSrv", "electionscan", "rust/horosa-western/src/election_scan_engine.rs"),
            ("IndiaElectionScanSrv", "indiaelectionscan", "rust/horosa-india/src/india_election_scan.rs"),
            ("QizhengElectionScanSrv", "qizhengelectionscan", "rust/horosa-qizheng/src/qizheng_scan_api.rs"),
        ):
            for method in ("conditiontypes", "scan", "explain"):
                symbol = f"{owner}.{method}"
                with self.subTest(symbol=symbol):
                    row = overrides[symbol]
                    route = f"reference/python/{family}/{method}"
                    self.assertIn(f"HTTP POST /api/v1/{route}", row["entrypoints"][0])
                    self.assertTrue(any(item.startswith(engine) for item in row["engine"]))
                    self.assertIn("rust/horosa-contract/src/reference_techniques/scan_protocol.rs::calculate", row["engine"])
                    self.assertIn("rust/horosa-contract/test-data/technique-http-python-scans-final.json.gz", row["fixtures"])
                    self.assertIn("rust/horosa-contract/test-data/technique-http-python-scans-historical-types.json.gz", row["fixtures"])
                    self.assertIn("election_scan_protocols_match_final_http_observations", " ".join(row["tests"]))
                    self.assertIn("final_scan_protocols_reach_the_registered_native_wrapper", " ".join(row["tests"]))


    def test_india_sources_keep_distinct_final_protocols_and_event_boundaries(self):
        spec = importlib.util.spec_from_file_location("reference_backend_evidence", UPDATER)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        overrides = module.override_table()
        for language, owner in (("java", "IndiaChartController"), ("python", "IndiaAstroSrv")):
            for method, engine in (("chart", "india_engine.rs::compute_india_chart"),
                                   ("rectify", "india_rectification_scan.rs::rectify_scan")):
                with self.subTest(language=language, method=method):
                    row = overrides[f"{owner}.{method}"]
                    self.assertIn(f"HTTP POST /api/v1/reference/{language}/india/{method}", row["entrypoints"][0])
                    self.assertIn("rust/horosa-contract/src/reference_techniques/india_protocol.rs::calculate", row["engine"])
                    self.assertIn(f"rust/horosa-india/src/{engine}", row["engine"])
                    for suffix in ("final", "stability") + (("events",) if method == "rectify" else ()):
                        self.assertIn(f"rust/horosa-contract/test-data/technique-http-{language}-india-{suffix}.json.gz",
                                      row["fixtures"])
                    self.assertIn("india_protocols_match_final_http_observations", " ".join(row["tests"]))
                    self.assertIn("final_india_protocols_reach_the_registered_native_wrapper", " ".join(row["tests"]))
                    self.assertIn("构建关联仍未证明", row["notes"])


if __name__ == "__main__":
    unittest.main()
