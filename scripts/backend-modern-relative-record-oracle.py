"""Record complete original Python /modern/relative responses without a server.

The actual ModernAstroSrv.relative handler, jsonpickle serialization, all five
modern chart classes, PerChart, calendar helper and Swiss files run unchanged.
Only CherryPy's transport is shimmed. Synthetic inputs and source/module/file
hashes are recorded; this script never writes to the reference or user data.
The output must not already exist, so an earlier recording is never overwritten.
"""
import argparse
import contextlib
import copy
import gzip
import hashlib
import io
import json
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SITE = ROOT / ".runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/Lib/site-packages"
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-modern-relative-original.json.gz"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def cases():
    a = {"date": "1990/01/01", "time": "12:15:31", "zone": "+08:00",
         "lat": "39n54", "lon": "116e24", "name": "Person A"}
    b = {"date": "2000/08/12", "time": "06:30:47", "zone": "-05:30",
         "lat": "40n42", "lon": "74w00", "name": "Person B"}
    pair = {"inner": a, "outer": b}
    tokyo = {"date": "1975/02/10", "time": "21:15:00", "zone": "+09:00",
             "lat": 35.6762, "lon": 139.6503}
    honolulu = {"date": "1990/01/01", "time": "08:00:00", "zone": "-10:00",
                "lat": 21.3069, "lon": -157.8583}
    west = {"inner": tokyo, "outer": honolulu}
    ancient = {"inner": {"date": "-0044/03/15", "time": "12:03:59", "zone": "+01:00",
                         "lat": "41n54", "lon": "12e30"},
               "outer": {"date": "0001/03/15", "time": "12:04:01", "zone": "-07:00",
                         "lat": "35n00", "lon": "106w00"}}
    reform = {"inner": {"date": "1500/02/29", "time": "23:59:59", "zone": "+00:53",
                        "lat": "48n51", "lon": "2e21"},
              "outer": {"date": "1700/03/01", "time": "00:00:00", "zone": "-05:30",
                        "lat": "40n42", "lon": "74w00"}}
    settings = {"hsys": 9, "zodiacal": 1, "siderealAyanamsa": "lahiri",
                "termsVariant": 1, "westNodeType": "true", "orbs": {"Venus": 7},
                "orbScale": 0.5}
    return [
        ("default-comparison", pair, False),
        ("explicit-comparison", {**pair, "relative": 0}, False),
        ("composite", {**pair, "relative": 1}, False),
        ("synastry", {**pair, "relative": 2}, False),
        ("time-space", {**pair, "relative": 3}, False),
        ("marks", {**pair, "relative": 4}, False),
        ("string-three-falls-back-to-comparison", {**pair, "relative": "3"}, False),
        ("bool-true-selects-composite", {**pair, "relative": True}, False),
        ("comparison-shared-orbs", {**pair, **settings, "relative": 0}, None),
        ("time-space-shared-settings", {**pair, **settings, "relative": 3}, None),
        ("marks-shared-settings", {**pair, **settings, "relative": 4}, None),
        ("top-level-southchart-not-propagated", {**pair, "relative": 3, "southchart": True}, None),
        ("time-space-overwrites-side-settings", {
            "inner": {**a, "hsys": 5, "zodiacal": 1, "tradition": True, "predictive": True},
            "outer": {**b, "hsys": 1, "zodiacal": 1, "tradition": True, "predictive": True},
            "hsys": 9, "zodiacal": 0, "relative": 3}, None),
        ("time-space-ignores-nested-options", {**pair, "relative": 3,
            "options": {"hsys": 9, "zodiacal": 1, "siderealAyanamsa": "lahiri"}}, None),
        ("time-space-negative-fractional-coordinate", {"relative": 3,
            "inner": {**a, "lat": -0.2, "lon": -0.2},
            "outer": {**b, "lat": -0.1, "lon": -0.1}}, None),
        ("time-space-numeric-offset", {"relative": 3,
            "inner": {**a, "zone": 5.51}, "outer": {**b, "zone": -3.75}}, None),
        ("time-space-rounds-half-minute", {"relative": 3,
            "inner": {**a, "date": "1900/01/01", "time": "00:00:00", "zone": "+00:00"},
            "outer": {**b, "date": "1900/01/01", "time": "00:01:00", "zone": "+00:00"}}, None),
        ("synastry-respects-side-reception", {"inner": {**a, "strongRecption": False},
              "outer": b, "relative": 2}, None),
        ("comparison-decimal-coordinates", {**west, "relative": 0}, None),
        ("synastry-decimal-coordinates", {**west, "relative": 2}, None),
        ("time-space-antimeridian", {**west, "relative": 3}, None),
        ("marks-antimeridian", {**west, "relative": 4}, None),
        ("time-space-antimeridian-reversed", {"inner": honolulu, "outer": tokyo, "relative": 3}, None),
        ("time-space-cross-era", {**ancient, "relative": 3}, None),
        ("marks-cross-era", {**ancient, "relative": 4}, None),
        ("time-space-civil-reform", {**reform, "relative": 3}, None),
        ("marks-civil-reform", {**reform, "relative": 4}, None),
        ("missing-inner", {"outer": b, "relative": 3}, True),
        ("missing-outer", {"inner": a, "relative": 4}, True),
        ("null-inner", {"inner": None, "outer": b, "relative": 0}, True),
        ("non-object-inner", {"inner": [], "outer": b, "relative": 3}, True),
        ("missing-date", {"inner": {k: v for k, v in a.items() if k != "date"},
                           "outer": b, "relative": 3}, True),
        ("missing-latitude", {"inner": {k: v for k, v in a.items() if k != "lat"},
                              "outer": b, "relative": 4}, True),
        ("null-request", None, True),
    ]


def record(reference, site):
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(site), str(reference / "astropy"),
                    str(reference / "flatlib-ctrad2"), str(reference / "vendor")]
    cherry = types.ModuleType("cherrypy")
    cherry.request = types.SimpleNamespace(method="POST", json=None)
    cherry.response = types.SimpleNamespace(headers={})
    cherry.expose = lambda fn: fn
    cherry.config = lambda **_: (lambda fn: fn)
    cherry.tools = types.SimpleNamespace(json_in=lambda: (lambda fn: fn))
    sys.modules["cherrypy"] = cherry
    with contextlib.redirect_stdout(io.StringIO()):
        import jsonpickle
        import swisseph
        from websrv.webmodernsrv import ModernAstroSrv

    server = ModernAstroSrv()
    recorded = []
    for name, request, must_fail in cases():
        # The reference mutates inner/outer. Preserve the actual input separately.
        cherry.request.json = copy.deepcopy(request)
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            response = json.loads(server.relative())
        failed = isinstance(response, dict) and "err" in response
        if must_fail is not None and failed != must_fail:
            raise RuntimeError(f"{name}: unexpected source outcome: {str(response)[:300]}")
        recorded.append({"name": name, "request": request, "expected": response})
        print(f"{name}: {'source-error' if failed else 'source-success'}", flush=True)

    paths = ["astropy/websrv/webmodernsrv.py", "astropy/websrv/helper.py",
             "astropy/astrostudy/modern/chartcomp.py", "astropy/astrostudy/modern/chartcomposite.py",
             "astropy/astrostudy/modern/chartsynastry.py", "astropy/astrostudy/modern/charttmspace.py",
             "astropy/astrostudy/modern/chartmarks.py", "astropy/astrostudy/helper.py",
             "astropy/astrostudy/perchart.py", "astropy/astrostudy/civil_calendar.py",
             "flatlib-ctrad2/flatlib/chart.py", "flatlib-ctrad2/flatlib/datetime.py",
             "flatlib-ctrad2/flatlib/geopos.py", "flatlib-ctrad2/flatlib/object.py",
             "flatlib-ctrad2/flatlib/ephem/swe.py"]
    assets = ["fixstars.cat", "sepl_18.se1", "semo_18.se1", "sepl_00.se1",
              "semo_00.se1", "seplm06.se1", "semom06.se1"]
    asset_root = reference / "flatlib-ctrad2/flatlib/resources/swefiles"
    return {"source": "Original ModernAstroSrv.relative, jsonpickle, five chart classes and PerChart; CherryPy transport shim only",
            "referenceCommit": "55c75c5b088252fbd718afeffa6d5bcb59254a0c",
            "sourceSha256": {path: digest(reference / path) for path in paths},
            "ephemerisSha256": {path: digest(asset_root / path) for path in assets},
            "swissVersion": swisseph.version, "swissModuleSha256": digest(Path(swisseph.__file__)),
            "jsonpickleVersion": jsonpickle.__version__,
            "jsonpickleModuleSha256": digest(Path(jsonpickle.__file__)),
            "cases": recorded}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--site", type=Path, default=SITE)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    reference, output = args.reference.resolve(), args.output.resolve()
    if not output.is_relative_to(ROOT.resolve()) or output.is_relative_to(reference):
        raise SystemExit("Output must be inside this workspace and outside the reference")
    if output.exists():
        raise SystemExit(f"Output already exists; choose a new output: {output}")
    result = record(reference, args.site.resolve())
    with output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as out:
                json.dump(result, out, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                out.write("\n")
    print(f"Recorded {len(result['cases'])} complete source cases to {output}")


if __name__ == "__main__":
    main()
