"""Record raw Python Germany error results without modifying prior fixtures.

Only CherryPy transport and jsonpickle encoding are replaced. Each response is
captured from the unchanged GermanyAstroSrv handler and PerChart source.
"""
import argparse
import contextlib
import copy
import hashlib
import io
import json
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SWISS = ROOT / ".artifacts/qizheng-original-python"
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-germany-raw-errors-original.json"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def requests():
    base = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 1,
            "frames": False, "declination": False}
    without = lambda *keys: {key: value for key, value in base.items() if key not in keys}
    return [
        ("empty", {}),
        *((f"missing-{key}", without(key)) for key in ("date", "time", "zone", "lat", "lon")),
        ("missing-multiple", without("time", "zone")),
        ("null-date", {**base, "date": None}),
        ("blank-lat", {**base, "lat": "  "}),
        ("coordinate-aliases", {**without("lat", "lon"), "latitude": "39n54", "longitude": "116e24"}),
        ("invalid-ad-string", {**base, "ad": "bad"}),
        ("invalid-ad-decimal-string", {**base, "ad": "1.0"}),
        ("invalid-ad-null", {**base, "ad": None}),
        ("invalid-date-format", {**base, "date": "1990/01"}),
    ]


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
        from websrv.webgermanysrv import GermanyAstroSrv

    server = GermanyAstroSrv()
    rows = []
    for name, request in requests():
        cherry.request.json = copy.deepcopy(request)
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            result = json.loads(server.midpoint())
        expected_kind = "compute_error" if name.startswith("invalid-") else "missing_param"
        if not isinstance(result, dict) or result.get("err") != expected_kind:
            raise RuntimeError(f"Unexpected source result for {name}: {result!r}")
        if expected_kind == "missing_param" and not isinstance(result.get("missing"), list):
            raise RuntimeError(f"Missing source list for {name}: {result!r}")
        if expected_kind == "compute_error" and not isinstance(result.get("detail"), str):
            raise RuntimeError(f"Missing source detail for {name}: {result!r}")
        rows.append({"name": name, "request": request, "expected": result})
        print(f"{name}: {result!r}")

    paths = ["astropy/websrv/webgermanysrv.py", "astropy/astrostudy/perchart.py",
             "flatlib-ctrad2/flatlib/datetime.py", "flatlib-ctrad2/flatlib/geopos.py"]
    previous = ROOT / "rust/horosa-contract/test-data/backend-germany-raw-protocol-original.json"
    return {"source": "Original GermanyAstroSrv.midpoint errors; transport and JSON shims only",
            "referenceDirectory": reference.name,
            "sourceSha256": {path: sha(reference / path) for path in paths},
            "previousFixtureSha256": sha(previous), "swissVersion": swisseph.version,
            "swissModuleSha256": sha(Path(swisseph.__file__)), "cases": rows}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=REFERENCE)
    parser.add_argument("--swiss-path", type=Path, default=SWISS)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError(f"Refusing to overwrite existing fixture: {args.output}")
    data = record(args.reference, args.swiss_path)
    with args.output.open("x", encoding="utf-8", newline="\n") as output:
        json.dump(data, output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        output.write("\n")
    print(f"Recorded {len(data['cases'])} Python error cases to {args.output}")


if __name__ == "__main__":
    main()
