"""Record getPdPoles directly from the unmodified reference on synthetic inputs."""
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "backend_pd_recorder", Path(__file__).with_name("record-backend-pd-parameters.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
BASE = common.BASE
ROOT = common.ROOT
REFERENCE = common.REFERENCE
PerChart = common.PerChart
push_classical_request = common.push_classical_request
pop_classical_request = common.pop_classical_request
swisseph = common.swisseph


def requests():
    cases = []
    def add(name, changes):
        cases.append({"name": name, "params": {**BASE, **changes}})
    for name, value in [
        ("roster-array", ["Spirit", "Syzygy"]),
        ("roster-csv", "Spirit, Syzygy"),
        ("roster-mixed-array", ["Spirit", None, "ignored", "Syzygy"]),
        ("roster-mixed-csv", "Spirit, ignored, Syzygy"),
        ("roster-invalid", 17),
        ("roster-unknown", "ignored"),
        ("roster-empty", " , "),
        ("roster-cusps-csv", "Desc, IC, Cusps"),
    ]:
        add(name, {"pdSignificators": value})
    for name, changes in [
        ("type-false", {"pdtype": False}), ("type-true", {"pdtype": True}),
        ("type-float-zero", {"pdtype": 0.0}), ("type-float-four", {"pdtype": 4.0}),
        ("type-null", {"pdtype": None}), ("type-string-zero", {"pdtype": "0"}),
        ("type-unknown", {"pdtype": 8}),
        ("projection-unknown-method", {"pdProjection": "bad", "pdMethod": "placidus"}),
        ("frame-unknown-cusps", {"pdFrame": "bad", "pdSignificators": ["Cusps"]}),
        ("true-position-false-string", {"pdTruePosition": "false", "pdtype": 1}),
        ("true-position-true-string", {"pdTruePosition": "true", "pdtype": 1}),
        ("ignore-lat-false-string", {"pdIgnoreSigLat": "false", "pdtype": 1}),
        ("ignore-lat-true-string", {"pdIgnoreSigLat": "true", "pdtype": 1}),
    ]:
        add(name, changes)
    return cases


def main():
    paths = ["astropy/astrostudy/perchart.py", "astropy/astrostudy/perpredict.py",
             "astropy/astrostudy/pd_engine.py", "astropy/astrostudy/pd_semiarc_pole.py",
             "flatlib-ctrad2/flatlib/ephem/swe.py"]
    cases = []
    for case in requests():
        with contextlib.redirect_stdout(io.StringIO()):
            token = push_classical_request(copy.deepcopy(case["params"]))
            try:
                chart = PerChart(copy.deepcopy(case["params"]))
                case["result"] = chart.getPredict().getPdPoles()
            except Exception as exc:
                case["sourceException"] = {"type": type(exc).__name__, "detail": str(exc)}
            finally:
                pop_classical_request(token)
        cases.append(case)
        print(f"{case['name']}: {len(case.get('result', {}).get('poles', {}))} poles", flush=True)
    fixture = {"meta": {"source": "unmodified reference PerChart.getPredict().getPdPoles()",
                        "swisseph": swisseph.version,
                        "sha256": {p: hashlib.sha256((REFERENCE / p).read_bytes()).hexdigest() for p in paths}},
               "cases": cases}
    output = ROOT / "rust/horosa-western/test-data/backend-pdpoles-parameters-original.json"
    output.write_text(json.dumps(fixture, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf8")
    print(f"wrote {len(cases)} reference cases to {output}")


if __name__ == "__main__":
    main()
