"""Re-execute frozen reviewer chart inputs against an actual source version.

The original kernel supplies chart classes and all methods; stored scalar object
attributes reproduce the reviewer's controlled mutations, including missing or
invalid fields. Expected values are obtained solely by invoking source methods.
"""
import argparse
import copy
from datetime import datetime
import hashlib
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True


def main():
    parser = argparse.ArgumentParser()
    for key in ("reference-root", "ephe-path", "input", "output"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument("--kind", choices=("natal", "yoga-ayurdaya"), required=True)
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    if args.output.resolve().is_relative_to(reference):
        raise SystemExit("Output must stay outside the read-only source")
    sys.path[:0] = [str(reference / "astropy"), str(reference / "flatlib-ctrad2")]
    import jsonpickle
    from flatlib.ephem import swe
    from astrostudy.india.india_chart_kernel import IndiaChartKernel
    from astrostudy.india.jyotish_engine import JyotishEngine

    if swe.swisseph.version != "2.10.03":
        raise SystemExit("Expected Swiss Ephemeris 2.10.03")
    swe.setPath(str(args.ephe_path.resolve()))
    source_files = sorted((reference / "astropy/astrostudy/india").rglob("*.py"))
    source_files += [reference / "astropy/astrostudy/nakshatra.py",
                     reference / "astropy/astrostudy/civil_calendar.py"]
    source_files += sorted((reference / "flatlib-ctrad2/flatlib").rglob("*.py"))
    hashes = {str(path.relative_to(reference)).replace("\\", "/"):
              hashlib.sha256(path.read_bytes()).hexdigest() for path in source_files}

    def encode(value):
        return json.loads(jsonpickle.encode(value, unpicklable=False, make_refs=False))

    def restore(raw, params):
        if raw is None:
            return None
        kernel = IndiaChartKernel(params)
        rows = raw.get("chart", raw)["objects"]
        restored = {}
        for row in rows:
            obj = copy.deepcopy(kernel.chart.get(row["id"]))
            for field in list(vars(obj)):
                if field not in row:
                    delattr(obj, field)
            for field, value in row.items():
                setattr(obj, field, copy.deepcopy(value))
            restored[row["id"]] = obj
        object_ids = set(kernel.chart.objects.content)
        angle_ids = set(kernel.chart.angles.content)
        kernel.chart.objects.content = {key: obj for key, obj in restored.items() if key in object_ids}
        kernel.chart.angles.content = {key: obj for key, obj in restored.items() if key in angle_ids}
        return kernel

    natal = {"remedies": "remedies", "functionalNature": "functional_nature",
             "kartari": "kartari", "sudarshana": "sudarshana", "outerPlanets": "outer_planets",
             "compatibility": "compatibility_shell", "shashtiamsa": "shashtiamsa",
             "sensitivePoints": "sensitive_points", "nadi": "nadi"}
    graha = {"naisargika": "naisargika_dasha", "mula": "mula_dasha",
             "sudarshanaChakra": "sudarshana_chakra_dasha", "taraDasha": "tara_dasha", "akkg": "akkg_dasha"}
    ayurdaya = {"yogas": "yogas", "ayurdaya": "ayurdaya", "ayurdayaFinal": "ayurdaya_final",
                "harana": "_ayurdaya_harana"}
    data = json.loads(args.input.read_text(encoding="utf-8"))
    for row in data["cases"]:
        params = row["params"]
        display = restore(row["display"], params)
        d1 = restore(row.get("d1"), params)
        chartnum = row.get("chartnum", row["display"].get("params", {}).get("chartnum", 1))
        engine = JyotishEngine(display, chartnum=chartnum, d1_perchart=d1,
                               dasha_seed=params.get("dashaSeed"), sthira_start=params.get("sthiraStart"),
                               dasha_system=params.get("dashaSystem"), dasha_year_days=params.get("dashaYearLength"),
                               dasha_variants=params.get("dashaVariants"), varga_variants=params.get("vargaVariant"),
                               karaka_scheme=params.get("karakaScheme"), yuddha_criterion=params.get("yuddhaCriterion"))
        now = datetime.fromisoformat(row.get("nowLocal", "2026-10-11 09:13:27.654321"))
        engine._now_local = lambda now=now: now

        def invoke(method, kwargs=None):
            try:
                return encode(getattr(engine, method)(**(kwargs or {})))
            except Exception:
                return None

        if args.kind == "natal":
            row["expected"] = {key: invoke(method) for key, method in natal.items()}
            row["expectedGraha"] = {key: invoke(method) for key, method in graha.items()}
        else:
            row["expected"] = {key: invoke(ayurdaya[key], row.get("helperKwargs") if key == "harana" else None)
                               for key in row["expected"]}
    for path in source_files:
        key = str(path.relative_to(reference)).replace("\\", "/")
        if hashlib.sha256(path.read_bytes()).hexdigest() != hashes[key]:
            raise SystemExit("Reference source changed during replay")
    data["sourceHashes"] = hashes
    data["replayGenerator"] = Path(__file__).name
    data["provenance"] = "Frozen independent reviewer chart inputs, re-executed against actual source methods; no expected values computed in the replayer."
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
    print(f"Replayed {len(data['cases'])} independent {args.kind} cases; {len(hashes)} verified source hashes")


if __name__ == "__main__":
    main()
