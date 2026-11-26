"""Pure checks for source-input identity and derived fixture projections.

These tests use synthetic JSON only and never execute a reference algorithm or
native implementation. The audited historical inputs remain read-only.
"""
import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts/audit" / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


recorder = load("western_derived_recorder_test", "record-western-derived-current-source.py")
extractor = load("western_derived_extractor_test", "extract-western-derived-current-source.py")
drift = load("western_derived_drift_test", "compare-western-derived-source-drift.py")


class InputManifestTests(unittest.TestCase):
    def test_all_original_entries_survive_deduplication_and_keep_their_identity(self):
        tasks, fixture_hashes = recorder.manifest(recorder.GROUPS)
        counts = {group: sum(origin["group"] == group for task in tasks for origin in task["origins"])
                  for group in recorder.GROUPS}
        self.assertEqual(counts, {
            "aux": 4, "reinit": 48, "su28": 84, "guo74": 17, "nakshatra": 3,
            "status": 41, "aspects": 26, "degrees": 28, "dignity": 69,
            "polar": 51, "relations": 145, "su28-fields": 55, "score": 1, "inline": 2,
        })
        identities = [(origin["group"], origin["index"]) for task in tasks for origin in task["origins"]]
        self.assertEqual(len(identities), 574)
        self.assertEqual(len(set(identities)), len(identities))
        self.assertEqual(len(tasks), 409)
        self.assertEqual(len(fixture_hashes), 13)
        ecliptic = next((task, origin) for task in tasks for origin in task["origins"]
                        if origin["group"] == "nakshatra" and origin["index"] == 2)
        self.assertNotIn("doubingSu28", ecliptic[1]["nativeRequest"])
        self.assertEqual(ecliptic[0]["sourceRequest"]["doubingSu28"], 2)


class SourceProjectionTests(unittest.TestCase):
    def setUp(self):
        self.objects = [
            {"id": "Moon", "lon": 2.0, "house": "House2", "mansion": None,
             "degreeGender": "female", "aboveHorizon": False, "isVOC": True,
             "dignities": {"ruler": "Mars"}, "_orbOverride": 7},
            {"id": "Sun", "lon": 1.0, "house": "House1", "sunPos": "morning",
             "isPeregrining": False},
        ]
        self.chart = {"objects": self.objects, "houses": [{"id": "House2", "lon": 30.0, "planets": []}],
                      "isDiurnal": False, "displayCoord": "ecliptic", "zodiacal": 1,
                      "nakshatras": {"Moon": {"nak28Index": 1}}, "antiscias": {"antiscia": []},
                      "fixedStarSu28": [{"id": "A", "ra": 10, "extra": 1}],
                      "su28Adjust": [{"id": "B", "ra": 20}],
                      "su28Virtual": [{"id": "C", "ra": 30, "extra": 2}],
                      "signsRA": [{"id": "Aries", "ra": 0}],
                      "signsRaDoubingSu28": [0], "beidou": [{"id": "D", "extra": 4}],
                      "beiji": [], "fixedStars": [{"id": "F", "extra": 5}]}
        self.wrapped = {"chart": self.chart, "lots": [{"id": "Pars", "lon": 20, "house": "House2"}],
                        "aspects": {"normalAsp": {}}, "receptions": {"normal": []},
                        "mutuals": {}, "declParallel": {"parallel": []}, "guoStarSect": {"houses": []},
                        "surround": {"planets": []}}
        self.extra = {"chart": self.wrapped, "positions": [{"id": "Sun", "lon": 1.0}]}

    def test_divisional_and_extra_endpoints_use_their_real_response_shapes(self):
        aux = extractor.project("aux", "chart12", self.wrapped)
        self.assertEqual([obj["id"] for obj in aux["objects"]], ["Moon", "Sun"])
        self.assertNotIn("house", aux["houses"][0])
        reinit = extractor.project("reinit", "chart12", self.wrapped)
        self.assertEqual(reinit["objects"][0]["_orbOverride"], 7)
        self.assertNotIn("_orbOverride", reinit["objects"][1])
        self.assertEqual(reinit["guoStarSect"], self.wrapped["guoStarSect"])
        harmonic = extractor.project("reinit", "harmonic", self.extra)
        self.assertEqual(harmonic["positions"], self.extra["positions"])
        self.assertNotIn("guoStarSect", harmonic)

    def test_selected_point_fields_preserve_order_null_and_presence(self):
        status = extractor.project("status", "harmonic", self.extra)
        self.assertEqual([x["id"] for x in status["objects"]], ["Moon", "Sun"])
        self.assertIs(status["chartDay"], False)
        self.assertIs(status["objects"][0]["aboveHorizon"], False)
        self.assertNotIn("aboveHorizon", status["objects"][1])
        degrees = extractor.project("degrees", "harmonic", self.extra)
        self.assertIsNone(degrees["objects"][0]["mansion"])
        self.assertNotIn("mansion", degrees["objects"][1])
        dignity = extractor.project("dignity", "harmonic", self.extra)
        self.assertEqual(dignity["objects"][0]["dignities"], {"ruler": "Mars"})
        self.assertIs(dignity["objects"][1]["isPeregrining"], False)

    def test_grouped_records_retain_full_tables_and_star_fields(self):
        aspects = extractor.project("aspects", "harmonic", self.extra)
        self.assertEqual(aspects["expected"], self.wrapped["aspects"])
        self.assertEqual(aspects["expectedObjectHouses"], {"Moon": "House2", "Sun": "House1"})
        self.assertIsNone(aspects["expectedHouses"][0]["ruler"])
        relations = extractor.project("relations", "harmonic", self.extra)
        self.assertEqual(relations["fields"]["declParallel"], {"parallel": []})
        self.assertNotIn("sunPos", relations["objects"][0])
        self.assertEqual(relations["objects"][1]["sunPos"], "morning")
        compact = extractor.project("su28", "harmonic", self.extra)["expected"]
        self.assertNotIn("extra", compact["stars"][0])
        self.assertEqual(compact["virtual"][0]["ra"], 30)
        full = extractor.project("su28-fields", "harmonic", self.extra)["fields"]
        self.assertEqual(full["fixedStarSu28"][0]["extra"], 1)
        self.assertEqual(extractor.project("polar", "harmonic", self.extra)["fields"]["fixedStars"][0]["extra"], 5)
        self.assertEqual(extractor.project("nakshatra", "harmonic", self.extra)["expected"]["nakshatras"], self.chart["nakshatras"])
        self.assertIs(extractor.project("inline", "harmonic", self.extra)["expected"], self.extra)


class SourceDriftTests(unittest.TestCase):
    def test_missing_fields_and_id_based_comparison_are_not_confused_with_order(self):
        samples, state = [], {"count": 0}
        before = [{"id": "A", "lon": 1.0}, {"id": "B", "lon": 2.0, "field": None}]
        after = [{"id": "B", "lon": 2.0, "field": None}, {"id": "A", "lon": 1.0001}]
        drift.compare(before, after, "objects", 0.0003, samples, state, keyed=True)
        self.assertEqual(state["count"], 0)
        drift.compare(drift.MISSING, drift.MISSING, "absent", 0.0003, samples, state)
        self.assertEqual(state["count"], 0)
        drift.compare(None, drift.MISSING, "field", 0.0003, samples, state)
        self.assertEqual(state["count"], 1)
        self.assertIn("missing from current", samples[0])


if __name__ == "__main__":
    unittest.main()
