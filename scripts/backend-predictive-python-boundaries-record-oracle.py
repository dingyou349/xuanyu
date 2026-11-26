"""Record flat PredictSrv AD and zodiacal request boundaries.

Synthetic requests execute the actual reference Python handler, PerChart and
Swiss. Only HTTP transport and jsonpickle encoding are replaced; no service is
started and no reference data is modified. This output is independent of the
existing predictive golden and is never overwritten.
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
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-predictive-python-boundaries-original.json.gz"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--swiss-path", type=Path, default=SWISS)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError(f"Output already exists: {args.output}")
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(args.swiss_path), str(args.reference / "astropy"),
                    str(args.reference / "flatlib-ctrad2"), str(args.reference / "vendor")]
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

    modern = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
              "lat": "30n00", "lon": "120e00", "hsys": 1,
              "datetime": "2026-10-29 12:34:56"}
    ancient = {**modern, "date": "0044/03/15", "datetime": "0020/03/15 12:00:00"}
    shapes = [
        ("ad-false", {**ancient, "ad": False}),
        ("ad-fraction", {**ancient, "ad": 0.9}),
        ("ad-fraction-string", {**ancient, "ad": "0.9"}),
        ("ad-null", {**ancient, "ad": None}),
        ("ad-one-string", {**ancient, "ad": "1"}),
        ("zodiacal-string-one", {**modern, "zodiacal": "1"}),
        ("zodiacal-one", {**modern, "zodiacal": 1}),
        ("zodiacal-title", {**modern, "zodiacal": "Sidereal"}),
        ("zodiacal-lower", {**modern, "zodiacal": "sidereal"}),
    ]
    server = PredictSrv()
    recorded = []
    for method in ("profection", "solararc", "planetaryarc"):
        for label, request in shapes:
            cherry.request.json = copy.deepcopy(request)
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                response = json.loads(getattr(server, method)())
            if not isinstance(response, dict):
                raise RuntimeError(f"{method}-{label}: source response is not an object")
            print(f"{method}-{label}: {'error' if 'err' in response else 'object'}", flush=True)
            recorded.append({"name": f"{method}-{label}", "method": method, "request": request,
                             "expected": response})
    paths = ["astropy/websrv/webpredictsrv.py", "astropy/websrv/_guards.py",
             "astropy/astrostudy/perchart.py", "astropy/astrostudy/perpredict.py",
             "astropy/astrostudy/solararc.py", "flatlib-ctrad2/flatlib/datetime.py",
             "flatlib-ctrad2/flatlib/predictives/profections.py"]
    metadata = {"source": "Current original flat Python PredictSrv/PerChart, with transport shim only",
                "referenceCommit": subprocess.check_output(["git", "-C", str(args.reference),
                                                              "rev-parse", "HEAD"], text=True).strip(),
                "sourceSha256": {path: sha(args.reference / path) for path in paths},
                "swissVersion": swisseph.version, "swissModuleSha256": sha(Path(swisseph.__file__)),
                "recorderSha256": sha(Path(__file__)), "cases": recorded}
    with args.output.open("xb") as raw:
        with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as packed:
            with io.TextIOWrapper(packed, encoding="utf-8", newline="\n") as out:
                json.dump(metadata, out, ensure_ascii=False, separators=(",", ":"))
                out.write("\n")
    print(f"Recorded {len(recorded)} Python predictive boundary cases to {args.output}")


if __name__ == "__main__":
    main()
