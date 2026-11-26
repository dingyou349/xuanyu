"""Record original /calc coordinate results without starting a server.

The actual reference WebCalcSrv methods and their flatlib constants execute
unchanged. Only CherryPy's request/response transport and jsonpickle's encoding
of the returned primitive dictionaries are replaced. Inputs are normalized as
CalcController does before forwarding them to Python.

Reproduce on Windows with the source checkout and the existing pyswisseph
2.10.3.2 dependency cache, or pass their paths explicitly.
"""
import argparse
import decimal
import hashlib
import json
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REFERENCE = Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c")
DEFAULT_SWISS = ROOT / ".artifacts/qizheng-original-python"
DEFAULT_OUTPUT = ROOT / "rust/horosa-western/test-data/backend-calc-coordinates-original.json"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def java_int(value, default):
    if value is None:
        return default
    if isinstance(value, bool):
        return int(value)
    try:
        text = str(value)
        if text.startswith(("0x", "0X")):
            number = int(text[2:], 16)
        else:
            number = int(decimal.Decimal(text))
        return (number + 2**31) % 2**32 - 2**31
    except (ValueError, decimal.InvalidOperation, OverflowError):
        return default


def forwarded(kind, request):
    if kind == "azimuth":
        required = ("jdn", "lat", "lon", "height", "temp", "press", "coordLat", "coordLon")
        result = {key: float(request[key]) for key in required}
        result["coordType"] = java_int(request.get("coordType"), 0)
    else:
        result = {key: float(request[key]) for key in ("lat", "lon")}
        result["type"] = java_int(request.get("type"), -1)
    return result


def record(reference, swiss_path):
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(swiss_path), str(reference / "astropy"), str(reference / "flatlib-ctrad2")]

    # Infrastructure shims; no astronomy method or source code is replaced.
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

    import swisseph
    from websrv.webcalc import WebCalcSrv

    base = {"jdn": 2451545.0, "lat": 39.9, "lon": 116.4, "height": 0,
            "temp": 20, "press": 1000, "coordLat": 12, "coordLon": 120}
    cases = [
        ("azimuth", "ecliptic-default", base),
        ("azimuth", "equatorial", {**base, "coordType": 1}),
        ("azimuth", "nonzero-flag-equatorial", {**base, "coordType": 2}),
        ("azimuth", "strings-and-fractional-flag", {**base, "jdn": "2451545.0", "lat": "39.9", "coordType": "1.9"}),
        ("azimuth", "default-invalid-flag", {**base, "coordType": "unknown"}),
        ("azimuth", "wrapped-flag", {**base, "coordType": "4294967296"}),
        ("azimuth", "scientific-wrapped-flag", {**base, "coordType": "4.294967296e9"}),
        ("azimuth", "zero-pressure-sea-level", {**base, "press": 0, "temp": 0}),
        ("azimuth", "zero-pressure-high-altitude", {**base, "press": 0, "temp": -10, "height": 2500}),
        ("azimuth", "at-horizon", {**base, "lon": 0, "lat": 0, "height": 0, "press": 1013.25,
                                   "temp": 10, "coordType": 1, "coordLon": 190.457072438026, "coordLat": 0}),
        ("azimuth", "below-horizon", {**base, "lon": 0, "lat": 0, "height": 0, "press": 1013.25,
                                      "temp": 10, "coordType": 1, "coordLon": 189.457072438026, "coordLat": 0}),
        ("azimuth", "at-horizon-mountain", {**base, "lon": 0, "lat": 0, "height": 2500, "press": 0,
                                            "temp": -10, "coordType": 1, "coordLon": 190.457072438026, "coordLat": 0}),
        ("azimuth", "explicit-atmosphere", {**base, "jdn": 2460310.75, "lon": -74.006, "lat": 40.7128,
                                             "height": 30, "press": 800, "temp": -5, "coordType": 1,
                                             "coordLon": 15, "coordLat": -20}),
        ("azimuth", "southern-high-latitude", {**base, "jdn": 2415020.5, "lon": 151.2, "lat": -70,
                                                "height": 15, "coordLon": 325.2, "coordLat": -38.4}),
        ("azimuth", "historical-unwrapped-coordinates", {**base, "jdn": 1612033.5833333335, "lat": 91,
                                                          "lon": 200, "coordLon": -15, "coordLat": 20}),
        ("cotrans", "ecliptic-default", {"lon": 120, "lat": 12}),
        ("cotrans", "equatorial-to-ecliptic", {"lon": 120, "lat": 12, "type": 1}),
        ("cotrans", "other-type-equatorial-to-ecliptic", {"lon": 120, "lat": 12, "type": 0}),
        ("cotrans", "fractional-string-ecliptic", {"lon": "330.25", "lat": "-32.75", "type": "-1.9"}),
        ("cotrans", "invalid-type-default", {"lon": 42.5, "lat": -27, "type": "unknown"}),
        ("cotrans", "wrapped-negative-flag", {"lon": 42.5, "lat": -27, "type": "4294967295"}),
        ("cotrans", "large-decimal-negative-flag", {"lon": 42.5, "lat": -27, "type": "999999999999999999999999999999999999999999999999"}),
        ("cotrans", "hex-negative-flag", {"lon": 42.5, "lat": -27, "type": "0xffffffff"}),
        ("cotrans", "boolean-flag", {"lon": 42.5, "lat": -27, "type": True}),
        ("cotrans", "unwrapped-negative-longitude", {"lon": -15, "lat": 90, "type": 1}),
        ("cotrans", "pole-and-wrap", {"lon": 720, "lat": -90, "type": -1}),
    ]
    server = WebCalcSrv()
    recorded = []
    for kind, name, request in cases:
        normalized = forwarded(kind, request)
        cherry.request.json = normalized
        expected = json.loads(getattr(server, kind)())
        if "err" in expected:
            raise RuntimeError(f"reference failed for {name}: {expected}")
        recorded.append({"kind": kind, "name": name, "request": request,
                         "forwardedToPython": normalized, "expected": expected})
    return {
        "source": "Original WebCalcSrv methods executed in process; CherryPy/jsonpickle transport shim only; CalcController input normalization",
        "referenceCommit": "55c75c5b088252fbd718afeffa6d5bcb59254a0c",
        "sourceSha256": {
            "astropy/websrv/webcalc.py": digest(reference / "astropy/websrv/webcalc.py"),
            "flatlib-ctrad2/flatlib/const.py": digest(reference / "flatlib-ctrad2/flatlib/const.py"),
            "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/CalcController.java": digest(reference / "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/CalcController.java"),
            "astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java": digest(reference / "astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java"),
        },
        "swissVersion": swisseph.version,
        "swissModuleSha256": digest(Path(swisseph.__file__)),
        "cases": recorded,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference", type=Path, default=DEFAULT_REFERENCE)
    parser.add_argument("--swiss-path", type=Path, default=DEFAULT_SWISS)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    result = record(args.reference, args.swiss_path)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Recorded {len(result['cases'])} source cases to {args.output}")


if __name__ == "__main__":
    main()
