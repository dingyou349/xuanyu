"""Record Python PredictSrv PD, TD and ZR request-protocol boundaries.

The CherryPy request and jsonpickle's JSON transport are the only shims. The
reference handlers, PerChart, prediction algorithms and Swiss run unchanged.
This writes a new fixture, never overwrites the earlier source recordings, and
does not start a service or mutate the reference checkout.
"""
import argparse
import contextlib
import copy
import gzip
import hashlib
import io
import json
import subprocess
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SWISS = ROOT / ".artifacts/qizheng-original-python"
OUTPUT = ROOT / "rust/horosa-service/test-data/backend-predictive-protocol-python-original.json.gz"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def requests():
    base = {"date": "0044/03/15", "time": "12:30:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 1, "pdaspects": [0]}
    short_pd = {**base, "pdYears": 3}
    zr = {**base, "startSign": "Gemini", "stopLevelIdx": 0}
    cases = []
    for method, request in [("pd", short_pd), ("td", base), ("zr", zr)]:
        for name, value, is_error in [
            ("bool-false", False, False), ("float-zero", 0.0, False),
            ("float-below-one", 0.9, False), ("float-above-one", 1.9, False),
            ("float-above-two", 2.1, False), ("string-integer-whitespace", " +1 ", False),
            ("string-float-zero", "0.0", True), ("string-float-one", "1.9", True),
            ("null", None, True),
        ]:
            cases.append((f"{method}-ad-{name}", method, {**request, "ad": value}, is_error))
        # A negative date remains BCE even when ad converts to one.
        cases.append((f"{method}-negative-date-ad-one", method,
                      {**request, "date": "-0044/03/15", "ad": 1}, False))

    # The raw Python handler reads pdYears and all chart settings only at the
    # top level. The workbench's nested aliases are unrelated to this protocol.
    cases.extend([
        ("pd-default-years", "pd", base, False),
        ("pd-nested-options-years-ignored", "pd", {**base, "options": {"pdYears": 1}}, False),
        ("pd-nested-pd-years-ignored", "pd", {**base, "pd": {"pdYears": 1}}, False),
        ("pd-top-years-one", "pd", {**base, "pdYears": 1}, False),
        ("pd-top-level-wins-over-nested", "pd", {**base, "pdYears": 3,
         "pd": {"pdYears": 1}, "options": {"pdYears": 2}}, False),
        ("pd-only-nested-chart-is-invalid", "pd", {"pd": short_pd}, True),
        ("td-nested-chart-options-ignored", "td", {**base, "options": {
            "clockwise": False, "zodiacal": 1, "siderealAyanamsa": "lahiri",
            "termsVariant": 1, "pdaspects": [45]}}, False),
        ("zr-nested-chart-options-ignored", "zr", {**zr, "options": {
            "ad": False, "zodiacal": 1, "siderealAyanamsa": "lahiri",
            "startSign": "Taurus", "stopLevelIdx": 3}}, False),
    ])
    return cases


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

    recorded = []
    server = PredictSrv()
    for name, method, request, expected_error in requests():
        cherry.request.json = copy.deepcopy(request)
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            response = json.loads(getattr(server, method)())
        error = isinstance(response, dict) and "err" in response
        if error != expected_error:
            raise RuntimeError(f"{name}: unexpected source response {str(response)[:300]}")
        if not error and not isinstance(response.get(method), list):
            raise RuntimeError(f"{name}: missing original {method} list")
        recorded.append({"name": name, "method": method, "request": request,
                         "expected": response})
        print(f"{name}: {'error' if error else str(len(response[method])) + ' rows'}", flush=True)
    paths = ["astropy/websrv/webpredictsrv.py", "astropy/websrv/_guards.py",
             "astropy/astrostudy/perchart.py", "astropy/astrostudy/perpredict.py",
             "astropy/astrostudy/termdirection.py", "astropy/astrostudy/zreleasing.py",
             "flatlib-ctrad2/flatlib/chart.py", "flatlib-ctrad2/flatlib/datetime.py",
             "flatlib-ctrad2/flatlib/ephem/swe.py"]
    commit = subprocess.check_output(["git", "-C", str(reference), "rev-parse", "HEAD"], text=True).strip()
    return {"source": "Original Python PredictSrv.pd/td/zr with PerChart; transport shim only",
            "referenceCommit": commit, "sourceSha256": {path: sha(reference / path) for path in paths},
            "swissVersion": swisseph.version, "swissModuleSha256": sha(Path(swisseph.__file__)),
            "cases": recorded}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--swiss-path", type=Path, default=SWISS)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError(f"Refusing to overwrite source recording: {args.output}")
    data = record(args.reference, args.swiss_path)
    with args.output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as out:
                json.dump(data, out, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                out.write("\n")
    print(f"Recorded {len(data['cases'])} cases to {args.output}")


if __name__ == "__main__":
    main()
