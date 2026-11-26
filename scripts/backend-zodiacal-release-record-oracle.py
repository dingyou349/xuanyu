"""Record the real reference PredictSrv.zr and its original PerChart.

Only CherryPy transport and jsonpickle's primitive JSON encoding are shimmed.
The handler, request-scoped classical settings, chart, Swiss ephemeris and
complete Zodiacal Releasing recursion all execute from the reference source.
No HTTP listener is started and neither source nor user data is modified.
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
SWISS = ROOT / ".artifacts/qizheng-original-python"
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-zodiacal-release-original.json.gz"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def record(reference, swiss_path):
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(swiss_path), str(reference / "astropy"),
                    str(reference / "flatlib-ctrad2"), str(reference / "vendor")]
    cherry = types.ModuleType("cherrypy")
    cherry.request = types.SimpleNamespace(method="POST", json=None)
    cherry.response = types.SimpleNamespace(headers={})
    cherry.expose = lambda fn: fn
    cherry.config = lambda **_: (lambda fn: fn)
    cherry.tools = types.SimpleNamespace(json_in=lambda: (lambda fn: fn))
    pickle = types.ModuleType("jsonpickle")
    pickle.encode = lambda value, unpicklable=False: json.dumps(value, allow_nan=False)
    sys.modules["cherrypy"] = cherry
    sys.modules["jsonpickle"] = pickle
    with contextlib.redirect_stdout(io.StringIO()):
        import swisseph
        from websrv.webpredictsrv import PredictSrv

    base = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 1}
    signs = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra",
             "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
    cases = [
        ("default-fortune-all-levels", base, False),
        ("null-fortune-all-levels", {**base, "startSign": None}, False),
        ("below-range-falls-back", {**base, "startSign": "Taurus", "stopLevelIdx": -1}, False),
        ("above-range-falls-back", {**base, "startSign": "Taurus", "stopLevelIdx": 4}, False),
        ("explicit-level-one", {**base, "startSign": "Taurus", "stopLevelIdx": 0}, False),
        ("explicit-level-two", {**base, "startSign": "Taurus", "stopLevelIdx": 1}, False),
        ("explicit-level-three", {**base, "startSign": "Taurus", "stopLevelIdx": 2}, False),
        ("explicit-level-four", {**base, "startSign": "Taurus", "stopLevelIdx": 3}, False),
        ("boolean-false-level", {**base, "startSign": "Taurus", "stopLevelIdx": False}, False),
        ("boolean-true-level", {**base, "startSign": "Taurus", "stopLevelIdx": True}, False),
        ("float-integer-level", {**base, "startSign": "Taurus", "stopLevelIdx": 1.0}, False),
        ("default-fortune-night", {**base, "time": "00:30:00", "stopLevelIdx": 0}, False),
        ("default-fortune-south", {**base, "date": "2024/04/05", "time": "05:06:00",
            "zone": "+10:00", "lat": "33s52", "lon": "151e13", "southchart": True,
            "stopLevelIdx": 0}, False),
        ("default-fortune-sidereal", {**base, "zodiacal": 1,
            "siderealAyanamsa": "lahiri", "stopLevelIdx": 0}, False),
        # True source boundary: rounding these numeric coordinates to the
        # nearest minute changes the Fortune sign from Taurus to Gemini.
        ("decimal-fortune-boundary", {**base, "lat": 39.9013, "lon": -160.65445,
            "stopLevelIdx": 0}, False),
        ("quantized-fortune-boundary", {**base, "lat": "39n54", "lon": "160w39",
            "stopLevelIdx": 0}, False),
        # Python PerChart reads the flat request; nested options are ignored.
        ("nested-options-ignored", {**base, "options": {"zodiacal": 1,
            "siderealAyanamsa": "lahiri"}, "stopLevelIdx": 0}, False),
        ("default-fortune-custom-objects", {**base, "objlists": ["Sun", "Moon"],
            "stopLevelIdx": 0}, None),
        ("default-fortune-needpars-disabled", {**base, "needpars": False, "stopLevelIdx": 0}, None),
        ("explicit-sign-needpars-disabled", {**base, "needpars": False,
            "startSign": "Taurus", "stopLevelIdx": 0}, None),
        ("nonstandard-offset", {**base, "zone": "-05:30", "startSign": "Libra", "stopLevelIdx": 1}, False),
        # Source numeric UTC offsets retain seconds: minute rounding changes
        # the civil date at midnight even though the natal JD is unchanged.
        ("numeric-zone-5.51-midnight", {**base, "date": "1990/01/01", "time": "00:00:00", "zone": 5.51, "startSign": "Libra", "stopLevelIdx": 1}, False),
        ("numeric-zone-5.504-midnight", {**base, "date": "1990/01/01", "time": "00:00:00", "zone": 5.504, "startSign": "Libra", "stopLevelIdx": 1}, False),
        ("numeric-zone-negative-5.51-midnight", {**base, "date": "1990/01/01", "time": "00:00:00", "zone": -5.51, "startSign": "Libra", "stopLevelIdx": 1}, False),
        ("historical-calendar", {**base, "date": "1500/02/29", "startSign": "Pisces", "stopLevelIdx": 0}, False),
        ("bce-calendar", {**base, "date": "-0044/03/15", "ad": -1, "startSign": "Gemini", "stopLevelIdx": 0}, False),
        ("missing-date", {key: value for key, value in base.items() if key != "date"}, True),
        ("invalid-gps-latitude", {**base, "gpsLat": 91}, True),
        ("unknown-sign", {**base, "startSign": "NotASign", "stopLevelIdx": 0}, True),
        ("empty-sign", {**base, "startSign": "", "stopLevelIdx": 0}, True),
        ("null-level", {**base, "startSign": "Taurus", "stopLevelIdx": None}, True),
        ("string-level", {**base, "startSign": "Taurus", "stopLevelIdx": "1"}, True),
        ("fractional-level", {**base, "startSign": "Taurus", "stopLevelIdx": 2.7}, False),
    ]
    cases.extend((f"sign-{sign.lower()}", {**base, "startSign": sign, "stopLevelIdx": 0}, False)
                 for sign in signs)
    server = PredictSrv()
    recorded = []
    for name, request, expected_error in cases:
        cherry.request.json = copy.deepcopy(request)
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            response = json.loads(server.zr())
        failed = "err" in response
        if expected_error is not None and failed != expected_error:
            raise RuntimeError(f"{name}: unexpected reference response {str(response)[:300]}")
        if not failed and not response.get("zr"):
            raise RuntimeError(f"{name}: reference did not produce release periods")
        print(f"{name}: {'error' if failed else str(len(response['zr'])) + ' top-level periods'}", flush=True)
        recorded.append({"name": name, "request": request, "expected": response})
    paths = ["astropy/websrv/webpredictsrv.py", "astropy/websrv/_guards.py",
             "astropy/astrostudy/perchart.py", "astropy/astrostudy/perchart_parts/lots.py",
             "astropy/astrostudy/perpredict.py", "astropy/astrostudy/zreleasing.py",
             "flatlib-ctrad2/flatlib/chart.py", "flatlib-ctrad2/flatlib/datetime.py",
             "flatlib-ctrad2/flatlib/tools/arabicparts.py"]
    return {"source": "Original PredictSrv.zr, PerChart and zreleasing; transport shim only",
            "referenceCommit": "55c75c5b088252fbd718afeffa6d5bcb59254a0c",
            "sourceSha256": {path: sha(reference / path) for path in paths},
            "swissVersion": swisseph.version, "swissModuleSha256": sha(Path(swisseph.__file__)),
            "cases": recorded}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--swiss-path", type=Path, default=SWISS)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    data = record(args.reference, args.swiss_path)
    with args.output.open("wb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as out:
                json.dump(data, out, ensure_ascii=False, separators=(",", ":"))
                out.write("\n")
    print(f"Recorded {len(data['cases'])} cases to {args.output}")


if __name__ == "__main__":
    main()
