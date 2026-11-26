"""Record the current Germany endpoint's Uranian points and midpoint output.

The original Python handler, PerChart, midpoint and flatlib/Swiss code execute
without modification. Only CherryPy transport and JSON encoding are shimmed.
No service is started and no input or old golden is overwritten.
"""
import argparse
import contextlib
import copy
import gzip
import hashlib
import io
import json
import math
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
SWISS = ROOT / ".artifacts/qizheng-original-python"
OUTPUT = ROOT / "rust/horosa-contract/test-data/backend-germany-sidereal-original.json"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def direction(value, latitude):
    # ModuleArguments.map turns numeric legacy coordinates into minute strings.
    minutes = math.floor(abs(value) * 60.0 + 0.5)
    marker = ("s" if value < 0 else "n") if latitude else ("w" if value < 0 else "e")
    return f"{minutes // 60}{marker}{minutes % 60:02d}"


def legacy_source_request(request):
    p = request["params"]
    return {"date": p["date"], "time": p["time"], "zone": p["zone"],
            "lat": direction(p["latitude"], True), "lon": direction(p["longitude"], False),
            "gender": p["gender"] == "male", "hsys": p.get("hsys", 0),
            "zodiacal": p.get("zodiacal", 0), "ad": 1}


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
        from flatlib import const

    base = {"date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 1,
            "frames": False, "declination": False}
    cases = [
        ("tropical", {**base, "zodiacal": 0}, ("tnp", "midpoints", "aspects"), None),
        ("sidereal-lahiri", {**base, "zodiacal": 1, "siderealAyanamsa": "lahiri"}, ("tnp",), None),
        ("sidereal-raman", {**base, "zodiacal": 1, "siderealAyanamsa": "raman"}, ("tnp",), None),
        ("sidereal-user", {**base, "zodiacal": 1, "siderealAyanamsa": "user",
                           "userAyanT0": 2451545.0, "userAyanDeg": 17.5},
         ("tnp", "midpoints", "aspects"), None),
    ]

    # Preserve every original legacy input, not only the two sidereal ones.
    # Source changes to equatorial coordinates and antipodal declination
    # contacts also affect the older tropical full-response snapshots.
    old_path = ROOT / "rust/server-rs/tests/goldens/germany.json.gz"
    with gzip.open(old_path, "rt", encoding="utf-8") as source:
        old_cases = json.load(source)["cases"]
    if len(old_cases) != 28:
        raise RuntimeError("historical Germany legacy case count changed")
    for old_case in old_cases:
        old_id = old_case["id"]
        old_request = old_case["request"]
        cases.append((f"legacy-{old_id}", legacy_source_request(old_request),
                      ("tnp", "midpoints", "aspects", "houseFrames", "declination"), old_request))

    # All old coordinate cases remain covered with identical inputs; RA adds
    # a second sidereal path using the old declination input except for mode.
    coordinate_path = ROOT / "rust/horosa-contract/test-data/germany-coordinates-v313.json"
    coordinate_cases = json.loads(coordinate_path.read_text(encoding="utf-8"))
    if len(coordinate_cases) != 4:
        raise RuntimeError("historical Germany coordinate case count changed")
    for old_case in coordinate_cases:
        cases.append((f"legacy-coord-{old_case['id']}", old_case["params"], ("coordMidpoints",), None))
    sidereal_decl = next(case["params"] for case in coordinate_cases if case["id"] == "sidereal_decl")
    cases.append(("sidereal-ra", {**sidereal_decl, "mpCoord": "ra"}, ("coordMidpoints",), None))

    # Old option cases also contain parallel/contact assertions from the
    # previous reference. Record their entire current response independently.
    options_path = ROOT / "rust/horosa-contract/test-data/germany-options-v313.json"
    option_cases = json.loads(options_path.read_text(encoding="utf-8"))
    if len(option_cases) != 4:
        raise RuntimeError("historical Germany option case count changed")
    for old_case in option_cases:
        cases.append((f"legacy-options-{old_case['id']}", old_case["params"], None, None))

    server = GermanyAstroSrv()
    rows = []
    for name, request, fields, legacy_request in cases:
        # The handler mutates its incoming dictionary; retain the actual input.
        cherry.request.json = copy.deepcopy(request)
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            result = json.loads(server.midpoint())
        if "err" in result or any(key.endswith("Error") for key in result):
            raise RuntimeError(f"reference case {name} failed: {result}")
        expected_ids = [] if request.get("school") == "cosmo" else list(const.LIST_URANIAN)
        if [item.get("id") for item in result.get("tnp", [])] != expected_ids:
            raise RuntimeError(f"reference case {name} returned unexpected TNPs")
        if not isinstance(result.get("midpoints"), list) or not isinstance(result.get("aspects"), dict):
            raise RuntimeError(f"reference case {name} has no complete midpoint result")
        if request.get("frames", True) and "houseFrames" not in result:
            raise RuntimeError(f"reference case {name} has no house frames")
        if request.get("declination", True) and "declination" not in result:
            raise RuntimeError(f"reference case {name} has no declination")
        if request.get("mpCoord") in ("ra", "decl") and "coordMidpoints" not in result:
            raise RuntimeError(f"reference case {name} has no coordinate midpoints")
        missing = [field for field in (fields or ()) if field not in result]
        if missing:
            raise RuntimeError(f"reference case {name} is missing {missing}: {result}")
        expected = {field: result[field] for field in fields} if fields else result
        row = {"name": name, "request": request, "expected": expected}
        if legacy_request is not None:
            row["legacyRequest"] = legacy_request
        rows.append(row)
        print(f"{name}: {len(result['tnp'])} TNP, {len(result['midpoints'])} midpoints")

    source_paths = [
        "astropy/websrv/webgermanysrv.py",
        "astropy/astrostudy/germany/chart_objects.py",
        "astropy/astrostudy/germany/midpoint.py",
        "astropy/astrostudy/germany/coord_midpoint.py",
        "astropy/astrostudy/germany/houseframes.py",
        "astropy/astrostudy/germany/declination.py",
        "astropy/astrostudy/perchart.py",
        "astropy/astrostudy/india/india_chart_kernel.py",
        "flatlib-ctrad2/flatlib/chart.py",
        "flatlib-ctrad2/flatlib/ephem/ephem.py",
        "flatlib-ctrad2/flatlib/ephem/eph.py",
        "flatlib-ctrad2/flatlib/ephem/swe.py",
        "flatlib-ctrad2/flatlib/const.py",
        "astropy/astrostudy/perchart_parts/aspects.py",
    ]
    return {
        "source": "Current GermanyAstroSrv.midpoint with original PerChart and flatlib; transport/JSON shims only",
        "referenceDirectory": reference.name,
        "sourceSha256": {path: sha(reference / path) for path in source_paths},
        "historicalInputSha256": {
            "rust/server-rs/tests/goldens/germany.json.gz": sha(old_path),
            "rust/horosa-contract/test-data/germany-coordinates-v313.json": sha(coordinate_path),
            "rust/horosa-contract/test-data/germany-options-v313.json": sha(options_path),
        },
        "swissVersion": swisseph.version,
        "swissModuleSha256": sha(Path(swisseph.__file__)),
        "cases": rows,
    }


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
    print(f"Recorded {len(data['cases'])} source cases to {args.output}")


if __name__ == "__main__":
    main()
