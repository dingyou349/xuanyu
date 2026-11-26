"""Record primary-direction parameter behavior from the unmodified reference.

Run from the repository root with the existing reference source and local
pyswisseph cache: `python -B scripts/audit/record-backend-pd-parameters.py`.
The recorder executes PerChart + PerPredict directly; it does not import Rust or
simulate the astronomy. Returned rows and normalized options are retained.
"""
import contextlib
import copy
import hashlib
import io
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
sys.dont_write_bytecode = True
sys.path[:0] = [str(ROOT / ".artifacts/qizheng-original-python"),
                str(REFERENCE / "astropy"), str(REFERENCE / "flatlib-ctrad2")]
with contextlib.redirect_stdout(io.StringIO()):
    import swisseph
    from astrostudy.perchart import PerChart, push_classical_request, pop_classical_request

BASE = {"date": "1990/03/15", "time": "12:30:00", "zone": "+08:00",
        "lat": "39N54", "lon": "116E28", "hsys": 1,
        "pdProjection": "ptolemy", "pdtype": 0, "pdYears": 15,
        "pdaspects": [0], "pdDirect": True, "pdConverse": True}


def requests():
    result = []
    def add(group, name, changes):
        result.append((group, name, {**BASE, **changes}))

    for name, significators, promissors in [
        ("array", ["Desc", "IC", "Spirit"], ["cusps"]),
        ("csv", "Desc, IC, Spirit", "cusps"),
        ("mixed-csv", "Desc, Unknown, IC, Spirit", "ignored,cusps"),
        ("mixed-array", ["Desc", "Unknown", "IC", None, "Spirit"], ["ignored", "cusps"]),
        ("empty-csv", " , ", " "),
        ("unknown-only", "Unknown", "ignored"),
        ("non-list-types", 17, {"cusps": True}),
    ]:
        add("rosters", name, {"pdSignificators": significators, "pdPromissorTypes": promissors})

    for name, years in [
        ("integer", 25), ("string-integer", "25"), ("fraction-low", "24.49"),
        ("fraction-tie-even-down", "24.5"), ("fraction-tie-even-up", "25.5"),
        ("fraction-number", 25.5), ("zero", 0), ("negative", -7),
        ("zero-adjacent", 0.49), ("half", 0.5), ("one-half", 1.5),
        ("bool-true", True), ("bool-false", False), ("null", None),
        ("string-nan", "NaN"), ("invalid-string", "bad"),
        ("invalid-array", []), ("invalid-object", {}), ("string-infinity", "inf"),
    ]:
        add("years", name, {"pdYears": years})

    for name, aspects in [
        ("minor-45", [45]), ("mixed-major-45", [0, 45, 90]),
        ("duplicate-45", [45, 45]), ("empty", []),
        ("not-a-list", "not-a-list"), ("invalid-element", ["bad"]),
        ("float-45", [45.0]), ("fraction-22-5", [22.5]),
        ("float-zero-opposition", [0.0, 180.0]),
    ]:
        add("aspects", name, {"pdaspects": aspects})
    for name, changes in [
        ("fraction-placidus", {"pdProjection": "placidus"}),
        ("fraction-mundane", {"pdtype": 1}),
        ("fraction-mundane-placidus", {"pdtype": 1, "pdProjection": "placidus"}),
        ("fraction-term", {"pdtype": 2}),
        ("fraction-release", {"pdFramework": "release"}),
        ("fraction-legacy", {"pdProjection": "horosa_legacy"}),
    ]:
        add("aspects", name, {"pdaspects": [22.5], **changes})
    # `_getPrimaryDirectionByMFrame` explicitly converts each item to float;
    # other source algorithms consume the original list. Preserve both the
    # accepted strings and the exceptions at those branch boundaries.
    for name, angle, changes in [
        ("string-fraction-core", "22.5", {}),
        ("string-fraction-mundane", "22.5", {"pdtype": 1}),
        ("string-integer-mundane", "45", {"pdtype": 1}),
        ("string-zero-mundane", "0", {"pdtype": 1}),
        ("bad-string-mundane", "bad", {"pdtype": 1}),
        ("string-fraction-mundane-placidus", "22.5", {"pdtype": 1, "pdProjection": "placidus"}),
        ("string-fraction-mundane-topocentric", "22.5", {"pdtype": 1, "pdProjection": "topocentric"}),
        ("string-fraction-term", "22.5", {"pdtype": 2}),
        ("string-fraction-release", "22.5", {"pdFramework": "release"}),
        ("string-fraction-legacy", "22.5", {"pdProjection": "horosa_legacy"}),
        ("negative-fraction-core", -22.5, {}),
        ("negative-fraction-mundane", -22.5, {"pdtype": 1}),
    ]:
        add("aspects", name, {"pdaspects": [angle], **changes})
    for name, changes in [
        ("direct-false-string", {"pdDirect": "false"}),
        ("converse-false-string", {"pdConverse": "false"}),
        ("zero-and-one-strings", {"pdDirect": "0", "pdConverse": "1"}),
        ("both-false-strings", {"pdDirect": "false", "pdConverse": "false"}),
        ("placidus-direct-false", {"pdProjection": "placidus", "pdDirect": "false"}),
        ("placidus-converse-false", {"pdProjection": "placidus", "pdConverse": "false"}),
    ]:
        add("switches", name, changes)

    for name, side in [
        ("side-right-string", "1"), ("side-left-string", "2"),
        ("side-zero-string", "0"), ("side-space-string", " 1 "),
        ("side-true", True), ("side-false", False),
        ("side-fraction-number", 1.9), ("side-fraction-string", "1.9"),
        ("side-unknown", 3), ("side-null", None),
    ]:
        add("switches", name, {"pdAspectSide": side, "pdaspects": [0, 60, 90]})

    for name, changes in [
        ("unknown-framework", {"pdFramework": "bad"}),
        ("unknown-projection", {"pdProjection": "bad"}),
        ("unknown-projection-method", {"pdProjection": "bad", "pdMethod": "placidus"}),
        ("unknown-frame-with-cusps", {"pdFrame": "bad", "pdSignificators": ["Cusps"]}),
        ("unknown-method", {"pdMethod": "bad", "pdProjection": None}),
        ("type-false", {"pdtype": False}), ("type-true", {"pdtype": True}),
        ("type-string-zero", {"pdtype": "0"}), ("type-null", {"pdtype": None}),
        ("type-unknown", {"pdtype": 8}), ("type-float-2", {"pdtype": 2.0}),
    ]:
        add("defaults", name, changes)
    return result


def main():
    paths = ["astropy/astrostudy/perchart.py", "astropy/astrostudy/perpredict.py",
             "astropy/astrostudy/pd_engine.py", "astropy/astrostudy/termdirection.py",
             "flatlib-ctrad2/flatlib/predictives/primarydirections.py", "flatlib-ctrad2/flatlib/ephem/swe.py"]
    cases = []
    for group, name, request in requests():
        with contextlib.redirect_stdout(io.StringIO()):
            token = push_classical_request(copy.deepcopy(request))
            try:
                chart = PerChart(copy.deepcopy(request))
                result = {"rows": chart.getPredict().getPrimaryDirection(),
                          "normalized": {"years": chart.pdYears,
                                         "significators": chart.pdSignificators,
                                         "promissors": chart.pdPromissorTypes,
                                         "projection": chart.pdProjection,
                                         "frame": chart.pdFrame, "framework": chart.pdFramework,
                                         "type": chart.pdtype}}
            except Exception as exc:
                result = {"sourceException": {"type": type(exc).__name__, "detail": str(exc)}}
            finally:
                pop_classical_request(token)
        cases.append({"group": group, "name": name, "params": request, **result})
        print(f"{group}/{name}: {len(result.get('rows', []))} rows", flush=True)
    fixture = {"meta": {"source": "unmodified reference PerChart.getPredict().getPrimaryDirection()",
                        "swisseph": swisseph.version,
                        "sha256": {p: hashlib.sha256((REFERENCE / p).read_bytes()).hexdigest() for p in paths}},
               "cases": cases}
    output = ROOT / "rust/horosa-western/test-data/backend-pd-parameters-original.json"
    output.write_text(json.dumps(fixture, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf8")
    print(f"wrote {len(cases)} reference cases to {output}")


if __name__ == "__main__":
    main()
