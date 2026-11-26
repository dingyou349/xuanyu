"""Record three actual flat Python predictive handlers, including annual series.

Only CherryPy transport and jsonpickle's plain JSON encoding are replaced. The
reference PredictSrv, PerChart, astrostudy algorithms, flatlib and Swiss execute
unaltered. The recorder starts no listener and does not write reference data.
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
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-predictive-python-original.json.gz"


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

    normal = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
              "lat": "30n00", "lon": "120e00", "hsys": 1}
    leap = {**normal, "date": "2000/02/29", "time": "23:45:30", "zone": "+10:00",
            "lat": "33s52", "lon": "151e12"}
    historic = {**normal, "date": "1500/02/29", "time": "07:15:00"}
    bce = {**normal, "date": "-0044/03/15", "time": "12:30:00", "ad": -1}
    cases = [
        # Absent, null and empty differ for source profection and solararc.
        ("profection-absent-ignores-options", "profection",
         {**normal, "nodeRetrograde": True, "asporb": 1}, "array"),
        ("profection-null-leap", "profection",
         {**leap, "datetime": None, "nodeRetrograde": True, "asporb": 1}, "array"),
        ("profection-empty-historic", "profection", {**historic, "datetime": ""}, "array"),
        ("profection-date-only-python-default", "profection",
         {**normal, "datetime": "2026-10-29"}, "object"),
        ("profection-date-only-explicit-one", "profection",
         {**normal, "datetime": "2026-10-29", "asporb": 1}, "object"),
        ("profection-dated-node", "profection",
         {**normal, "datetime": "2026-10-29 12:34:56", "dirZone": "-05:30",
          "asporb": -1, "nodeRetrograde": True}, "object"),
        ("solararc-absent-source-error", "solararc", normal, "error"),
        ("solararc-null-leap", "solararc",
         {**leap, "datetime": None, "asporb": 1, "nodeRetrograde": True}, "array"),
        ("solararc-empty-historic", "solararc", {**historic, "datetime": ""}, "array"),
        ("solararc-date-only", "solararc", {**normal, "datetime": "2026-10-29"}, "object"),
        ("solararc-dated-node", "solararc",
         {**normal, "datetime": "2026-10-29 12:34:56", "dirZone": "-05:30",
          "asporb": 2, "nodeRetrograde": True}, "object"),
        ("planetaryarc-absent-sun", "planetaryarc", {**normal, "arcSource": "Sun"}, "array"),
        ("planetaryarc-null-leap", "planetaryarc",
         {**leap, "datetime": None, "arcSource": "Moon", "nodeRetrograde": True}, "array"),
        ("planetaryarc-empty-bce", "planetaryarc",
         {**bce, "datetime": "", "arcSource": "Mercury"}, "array"),
        ("planetaryarc-date-only", "planetaryarc",
         {**normal, "datetime": "2026-10-29", "arcSource": "Sun"}, "object"),
        ("planetaryarc-dated-node", "planetaryarc",
         {**normal, "datetime": "2026-10-29 12:34:56", "dirZone": "-05:30",
          "arcSource": "Mercury", "asporb": 2, "nodeRetrograde": True}, "object"),
        ("profection-invalid-gps", "profection",
         {**normal, "datetime": "2026-10-29", "gpsLat": 91}, "error"),
        ("solararc-invalid-gps", "solararc",
         {**normal, "datetime": "2026-10-29", "gpsLat": 91}, "error"),
        ("planetaryarc-invalid-gps", "planetaryarc",
         {**normal, "datetime": "2026-10-29", "gpsLat": 91}, "error"),
    ]
    server = PredictSrv()
    recorded = []
    for name, method, request, shape in cases:
        cherry.request.json = copy.deepcopy(request)
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            response = json.loads(getattr(server, method)())
        actual_shape = ("array" if isinstance(response, list) else
                        "error" if isinstance(response, dict) and "err" in response else
                        "object" if isinstance(response, dict) else "other")
        if actual_shape != shape:
            raise RuntimeError(f"{name}: expected source {shape}, got {actual_shape}: {str(response)[:300]}")
        if shape == "array" and len(response) != 99:
            raise RuntimeError(f"{name}: source annual series length {len(response)} != 99")
        print(f"{name}: {actual_shape}" + (f" ({len(response)} years)" if shape == "array" else ""), flush=True)
        recorded.append({"name": name, "method": method, "request": request, "expected": response})
    paths = ["astropy/websrv/webpredictsrv.py", "astropy/websrv/_guards.py",
             "astropy/astrostudy/perchart.py", "astropy/astrostudy/perpredict.py",
             "astropy/astrostudy/civil_calendar.py", "astropy/astrostudy/solararc.py",
             "flatlib-ctrad2/flatlib/predictives/profections.py",
             "flatlib-ctrad2/flatlib/chart.py", "flatlib-ctrad2/flatlib/datetime.py",
             "flatlib-ctrad2/flatlib/ephem/tools.py"]
    commit = subprocess.check_output(["git", "-C", str(reference), "rev-parse", "HEAD"], text=True).strip()
    return {"source": "Original PredictSrv.profection/solararc/planetaryarc and PerChart; transport shim only",
            "referenceCommit": commit, "sourceSha256": {path: sha(reference / path) for path in paths},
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
    print(f"Recorded {len(data['cases'])} complete responses to {args.output}")


if __name__ == "__main__":
    main()
